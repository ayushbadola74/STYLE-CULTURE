"""User SQLAlchemy ORM model."""

from __future__ import annotations

from decimal import Decimal
from typing import TYPE_CHECKING, List, Optional

from sqlalchemy import Boolean, CheckConstraint, Float, Integer, Numeric, String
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
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    # Populated in Phase 2 when authentication is implemented
    password_hash: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    gender: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    height_cm: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    body_shape: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    skin_tone: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    preferred_size: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    preferred_style: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    preferred_budget: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 2), nullable=True)
    photo_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    orders: Mapped[List["Order"]] = relationship("Order", back_populates="user")
