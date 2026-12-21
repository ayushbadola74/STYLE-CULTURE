"""Supabase JWT verification and reusable FastAPI authentication dependencies."""

from __future__ import annotations

import logging
from functools import lru_cache
from typing import Any, Dict, Optional

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient
from jwt.exceptions import ExpiredSignatureError, InvalidTokenError, PyJWKClientError
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.session import get_db
from app.models.user import User

logger = logging.getLogger(__name__)

# Supported Supabase signing algorithms (explicit allowlist; never permits "none")
_ASYMMETRIC_ALGS = {"RS256", "ES256"}
_SYMMETRIC_ALGS = {"HS256"}
_ALLOWED_ALGS = _ASYMMETRIC_ALGS | _SYMMETRIC_ALGS

_bearer_scheme = HTTPBearer(auto_error=False)


class AuthenticatedUser(BaseModel):
    """Verified identity extracted strictly from a Supabase access token."""

    supabase_user_id: str
    email: Optional[str] = None
    role: Optional[str] = None
    user_metadata: Dict[str, Any] = Field(default_factory=dict)
    email_verified: bool = False


def _unauthorized(detail: str) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


@lru_cache(maxsize=4)
def _get_jwk_client(jwks_url: str) -> PyJWKClient:
    return PyJWKClient(jwks_url, cache_keys=True, lifespan=3600, timeout=5)


def verify_supabase_token(token: str) -> AuthenticatedUser:
    """
    Verify a Supabase access token using:
    - JWKS (RS256 / ES256) when SUPABASE_URL is configured (modern Supabase signing keys).
    - HS256 shared secret when SUPABASE_JWT_SECRET is configured (legacy Supabase projects).
    """
    settings = get_settings()
    if not settings.is_supabase_auth_configured:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Supabase authentication is not configured. "
                "Set SUPABASE_URL (for JWKS) and/or SUPABASE_JWT_SECRET."
            ),
        )

    try:
        header = jwt.get_unverified_header(token)
    except InvalidTokenError as exc:
        raise _unauthorized("Invalid authentication token header.") from exc

    alg = header.get("alg")
    if alg not in _ALLOWED_ALGS:
        raise _unauthorized("Unsupported authentication token algorithm.")

    decode_options = {
        "verify_signature": True,
        "verify_exp": True,
        "verify_aud": True,
        "verify_iss": bool(settings.supabase_issuer),
    }

    try:
        if alg in _ASYMMETRIC_ALGS:
            if not settings.supabase_jwks_url:
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail="SUPABASE_URL is required to verify asymmetric Supabase tokens.",
                )
            jwk_client = _get_jwk_client(settings.supabase_jwks_url)
            signing_key = jwk_client.get_signing_key_from_jwt(token)
            payload = jwt.decode(
                token,
                signing_key.key,
                algorithms=[alg],
                audience="authenticated",
                issuer=settings.supabase_issuer,
                options=decode_options,
            )
        else:
            if not settings.supabase_jwt_secret:
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail="SUPABASE_JWT_SECRET is required to verify HS256 Supabase tokens.",
                )
            payload = jwt.decode(
                token,
                settings.supabase_jwt_secret,
                algorithms=["HS256"],
                audience="authenticated",
                issuer=settings.supabase_issuer,
                options=decode_options,
            )
    except ExpiredSignatureError as exc:
        raise _unauthorized("Authentication token has expired. Please sign in again.") from exc
    except PyJWKClientError as exc:
        logger.warning("Failed to fetch Supabase JWKS keys: %s", exc.__class__.__name__)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication verification service is temporarily unavailable.",
        ) from exc
    except InvalidTokenError as exc:
        raise _unauthorized("Invalid authentication token.") from exc

    sub = payload.get("sub")
    if not sub or not isinstance(sub, str):
        raise _unauthorized("Authentication token is missing a valid user identifier.")

    email = payload.get("email")
    user_metadata = payload.get("user_metadata")
    app_metadata = payload.get("app_metadata")
    email_verified = bool(
        (isinstance(user_metadata, dict) and user_metadata.get("email_verified"))
        or (isinstance(app_metadata, dict) and app_metadata.get("provider") == "email")
    )

    return AuthenticatedUser(
        supabase_user_id=sub,
        email=email.strip().lower() if isinstance(email, str) and email.strip() else None,
        role=payload.get("role") if isinstance(payload.get("role"), str) else None,
        user_metadata=user_metadata if isinstance(user_metadata, dict) else {},
        email_verified=email_verified,
    )


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer_scheme),
) -> AuthenticatedUser:
    """FastAPI dependency enforcing a valid Supabase Bearer access token."""
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise _unauthorized("Authentication required. Provide a valid Bearer token.")
    return verify_supabase_token(credentials.credentials.strip())


def get_optional_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer_scheme),
) -> Optional[AuthenticatedUser]:
    """
    Allow guest access when no Authorization header is provided, while strictly
    verifying the token (returning 401/503) if one is supplied.
    """
    if credentials is None:
        return None
    if credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise _unauthorized("Invalid authorization header. Provide a Bearer token.")
    return verify_supabase_token(credentials.credentials.strip())


def require_admin(
    auth_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> User:
    """
    Enforce trusted server-side admin RBAC against PostgreSQL.
    - Missing/invalid/expired token -> 401 Unauthorized (via get_current_user)
    - Unconfigured DB / Supabase -> 503 Service Unavailable
    - Authenticated non-admin or inactive user -> 403 Forbidden
    Never trusts client-supplied role claims, headers, or user IDs.
    """
    user = db.scalar(
        select(User).where(User.supabase_user_id == auth_user.supabase_user_id)
    )
    if user is None or not user.is_active or user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator privileges are required for this action.",
        )
    return user
