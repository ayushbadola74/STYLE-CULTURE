"""User profile Pydantic schemas (auth credentials deferred to Phase 2)."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class UserProfileBase(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    gender: Optional[str] = Field(default=None, max_length=30)
    height_cm: Optional[float] = Field(default=None, ge=100, le=250)
    body_shape: Optional[str] = Field(default=None, max_length=50)
    skin_tone: Optional[str] = Field(default=None, max_length=50)
    preferred_size: Optional[str] = Field(default=None, max_length=20)
    preferred_style: Optional[str] = Field(default=None, max_length=80)
    preferred_budget: Optional[Decimal] = Field(default=None, ge=0)
    photo_url: Optional[str] = Field(default=None, max_length=500)


class UserProfileCreate(UserProfileBase):
    email: str = Field(min_length=5, max_length=255, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class UserProfileUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=150)
    gender: Optional[str] = Field(default=None, max_length=30)
    height_cm: Optional[float] = Field(default=None, ge=100, le=250)
    body_shape: Optional[str] = Field(default=None, max_length=50)
    skin_tone: Optional[str] = Field(default=None, max_length=50)
    preferred_size: Optional[str] = Field(default=None, max_length=20)
    preferred_style: Optional[str] = Field(default=None, max_length=80)
    preferred_budget: Optional[Decimal] = Field(default=None, ge=0)
    photo_url: Optional[str] = Field(default=None, max_length=500)


class UserProfileResponse(UserProfileBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    is_active: bool
    created_at: datetime
    updated_at: datetime
