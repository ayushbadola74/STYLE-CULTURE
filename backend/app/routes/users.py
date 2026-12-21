"""Authenticated user profile endpoints backed strictly by PostgreSQL."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.auth import AuthenticatedUser, get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.user import UserProfileResponse, UserProfileUpdate
from app.services.user_service import get_or_create_user_profile, update_user_profile

router = APIRouter(prefix="/api/users", tags=["Users"])


@router.get("/me", response_model=UserProfileResponse)
def get_my_profile(
    auth_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> User:
    """Retrieve (or provision on first login) the authenticated user's own profile."""
    return get_or_create_user_profile(db, auth_user)


@router.put("/me", response_model=UserProfileResponse)
def update_my_profile(
    payload: UserProfileUpdate,
    auth_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> User:
    """Update profile details strictly for the authenticated user."""
    user = get_or_create_user_profile(db, auth_user)
    return update_user_profile(db, user, payload)
