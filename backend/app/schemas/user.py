"""User profile and authenticated identity Pydantic schemas."""

from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


def _normalize_string_list(value: Optional[List[str]]) -> Optional[List[str]]:
    if value is None:
        return None
    cleaned: List[str] = []
    seen = set()
    for item in value:
        s = item.strip()
        if not s:
            continue
        key = s.lower()
        if key not in seen:
            seen.add(key)
            cleaned.append(s)
    return cleaned


def _validate_dob(value: Optional[date]) -> Optional[date]:
    if value is None:
        return None
    if value > date.today():
        raise ValueError("Date of birth cannot be in the future.")
    if value.year < 1900:
        raise ValueError("Date of birth must be after 1900.")
    return value


class UserProfileBase(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    phone: Optional[str] = Field(
        default=None,
        max_length=30,
        pattern=r"^\+?[0-9\s\-()]{7,20}$",
    )
    gender: Optional[str] = Field(default=None, max_length=30)
    date_of_birth: Optional[date] = None
    height_cm: Optional[float] = Field(default=None, ge=100, le=250)
    body_shape: Optional[str] = Field(default=None, max_length=50)
    skin_tone: Optional[str] = Field(default=None, max_length=50)
    preferred_size: Optional[str] = Field(default=None, max_length=20)
    preferred_style: Optional[str] = Field(default=None, max_length=80)
    preferred_colors: Optional[List[str]] = Field(default=None, max_length=20)
    preferred_budget: Optional[Decimal] = Field(default=None, ge=0)
    preferred_occasions: Optional[List[str]] = Field(default=None, max_length=20)
    photo_url: Optional[str] = Field(default=None, max_length=500)

    _check_dob = field_validator("date_of_birth")(_validate_dob)
    _check_colors = field_validator("preferred_colors")(_normalize_string_list)
    _check_occasions = field_validator("preferred_occasions")(_normalize_string_list)


class UserProfileCreate(UserProfileBase):
    email: str = Field(min_length=5, max_length=255, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class UserProfileUpdate(BaseModel):
    # Reject unknown fields (prevents injecting user_id, supabase_user_id, email, etc.)
    model_config = ConfigDict(extra="forbid")

    name: Optional[str] = Field(default=None, min_length=1, max_length=150)
    phone: Optional[str] = Field(
        default=None,
        max_length=30,
        pattern=r"^\+?[0-9\s\-()]{7,20}$",
    )
    gender: Optional[str] = Field(default=None, max_length=30)
    date_of_birth: Optional[date] = None
    height_cm: Optional[float] = Field(default=None, ge=100, le=250)
    body_shape: Optional[str] = Field(default=None, max_length=50)
    skin_tone: Optional[str] = Field(default=None, max_length=50)
    preferred_size: Optional[str] = Field(default=None, max_length=20)
    preferred_style: Optional[str] = Field(default=None, max_length=80)
    preferred_colors: Optional[List[str]] = Field(default=None, max_length=20)
    preferred_budget: Optional[Decimal] = Field(default=None, ge=0)
    preferred_occasions: Optional[List[str]] = Field(default=None, max_length=20)
    photo_url: Optional[str] = Field(default=None, max_length=500)

    _check_dob = field_validator("date_of_birth")(_validate_dob)
    _check_colors = field_validator("preferred_colors")(_normalize_string_list)
    _check_occasions = field_validator("preferred_occasions")(_normalize_string_list)


class UserProfileResponse(UserProfileBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    supabase_user_id: Optional[str] = None
    email: str
    role: str = "user"
    is_active: bool
    created_at: datetime
    updated_at: datetime


class AuthMeResponse(BaseModel):
    supabase_user_id: str
    email: Optional[str] = None
    role: Optional[str] = None
    email_verified: bool = False
    database_configured: bool = False
    profile: Optional[UserProfileResponse] = None
