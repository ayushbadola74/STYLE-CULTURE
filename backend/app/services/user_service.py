"""Database-backed user profile provisioning and update service."""

from __future__ import annotations

import logging
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.auth import AuthenticatedUser
from app.models.user import User
from app.schemas.user import UserProfileUpdate

logger = logging.getLogger(__name__)


def _derive_default_name(auth_user: AuthenticatedUser) -> str:
    meta = auth_user.user_metadata or {}
    for key in ("full_name", "name"):
        val = meta.get(key)
        if isinstance(val, str) and val.strip():
            return val.strip()[:150]
    if auth_user.email:
        local = auth_user.email.split("@", 1)[0].replace(".", " ").replace("_", " ").strip()
        if local:
            return local.title()[:150]
    return "STYLE CULTURE Member"


def get_or_create_user_profile(db: Session, auth_user: AuthenticatedUser) -> User:
    """
    Fetch the PostgreSQL User linked to the verified Supabase token, or create one.
    Rejects email collisions belonging to a different Supabase user with HTTP 409.
    """
    user: Optional[User] = db.scalar(
        select(User).where(User.supabase_user_id == auth_user.supabase_user_id)
    )
    if user is not None:
        return user

    if not auth_user.email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Authenticated account is missing an email address required to create a profile.",
        )

    normalized_email = auth_user.email.strip().lower()
    existing_by_email = db.scalar(
        select(User).where(func.lower(User.email) == normalized_email)
    )
    if existing_by_email is not None:
        if existing_by_email.supabase_user_id and (
            existing_by_email.supabase_user_id != auth_user.supabase_user_id
        ):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this email is already registered to another user.",
            )
        if not auth_user.email_verified:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this email already exists. Verify your email before linking.",
            )
        existing_by_email.supabase_user_id = auth_user.supabase_user_id
        try:
            db.commit()
            db.refresh(existing_by_email)
            return existing_by_email
        except IntegrityError as exc:
            db.rollback()
            logger.warning("Integrity error while linking user email: %s", exc.__class__.__name__)
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Unable to link profile due to a duplicate account conflict.",
            ) from exc

    new_user = User(
        supabase_user_id=auth_user.supabase_user_id,
        email=normalized_email,
        name=_derive_default_name(auth_user),
        is_active=True,
    )
    db.add(new_user)
    try:
        db.commit()
        db.refresh(new_user)
        return new_user
    except IntegrityError as exc:
        db.rollback()
        # Handle concurrent first-request race safely
        existing = db.scalar(
            select(User).where(User.supabase_user_id == auth_user.supabase_user_id)
        )
        if existing is not None:
            return existing
        logger.warning("Duplicate email or user conflict during provisioning.")
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        ) from exc


def update_user_profile(db: Session, user: User, payload: UserProfileUpdate) -> User:
    """Apply validated partial profile updates to the authenticated user's own record."""
    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        return user

    for field, value in updates.items():
        if field == "name" and value is not None:
            value = value.strip()
        if field == "phone" and value is not None:
            value = value.strip()
        setattr(user, field, value)

    try:
        db.commit()
        db.refresh(user)
        return user
    except IntegrityError as exc:
        db.rollback()
        logger.warning("Integrity error while updating user profile: %s", exc.__class__.__name__)
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Profile update conflicts with existing account data.",
        ) from exc
