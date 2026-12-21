"""Authenticated identity endpoint backed by Supabase JWT verification."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.auth import AuthenticatedUser, get_current_user
from app.core.config import get_settings
from app.db.session import get_session_factory
from app.schemas.user import AuthMeResponse, UserProfileResponse
from app.services.user_service import get_or_create_user_profile

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.get("/me", response_model=AuthMeResponse)
def get_authenticated_user(
    auth_user: AuthenticatedUser = Depends(get_current_user),
) -> AuthMeResponse:
    """
    Return the verified Supabase user identity and sync/return the linked PostgreSQL profile
    when PostgreSQL is configured.
    """
    settings = get_settings()
    profile_response = None

    if settings.is_database_configured:
        session_factory = get_session_factory()
        if session_factory is not None:
            db: Session = session_factory()
            try:
                user_record = get_or_create_user_profile(db, auth_user)
                profile_response = UserProfileResponse.model_validate(user_record)
            finally:
                db.close()

    return AuthMeResponse(
        supabase_user_id=auth_user.supabase_user_id,
        email=auth_user.email,
        role=auth_user.role,
        email_verified=auth_user.email_verified,
        database_configured=settings.is_database_configured,
        profile=profile_response,
    )
