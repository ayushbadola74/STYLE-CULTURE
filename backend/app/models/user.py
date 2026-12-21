"""User SQLAlchemy ORM model."""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import TYPE_CHECKING, List, Optional

from sqlalchemy import JSON, Boolean, CheckConstraint, Date, Float, Integer, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin

if TYPE_CHECKING:
    from app.models.order import Order


class User(Base, TimestampMixin):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint(
            "height_cm IS NULL OR (height_cm >= 100 AND height_cm <= 250)",
            name="ck_users_height_cm_range",
        ),
        CheckConstraint(
            "preferred_budget IS NULL OR preferred_budget >= 0",
            name="ck_users_preferred_budget_non_negative",
        ),
        CheckConstraint(
            "role IN ('user', 'admin')",
            name="ck_users_role_valid",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    # Links strictly to Supabase auth.users.id (JWT "sub")
    supabase_user_id: Mapped[Optional[str]] = mapped_column(
        String(64), unique=True, nullable=True, index=True
    )
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    # Unused with Supabase Auth; retained nullable for schema compatibility (never stores plaintext)
    password_hash: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    phone: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    gender: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    date_of_birth: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    height_cm: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    body_shape: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    skin_tone: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    preferred_size: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    preferred_style: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    preferred_colors: Mapped[Optional[List[str]]] = mapped_column(JSON, nullable=True)
    preferred_budget: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 2), nullable=True)
    preferred_occasions: Mapped[Optional[List[str]]] = mapped_column(JSON, nullable=True)
    photo_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    # Trusted server-side authorization role (never writable via public profile endpoints)
    role: Mapped[str] = mapped_column(
        String(20), default="user", server_default="user", nullable=False, index=True
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    orders: Mapped[List["Order"]] = relationship("Order", back_populates="user")
