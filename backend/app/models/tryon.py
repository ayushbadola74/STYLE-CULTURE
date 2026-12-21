"""SQLAlchemy model for AI Virtual Try-On job metadata (never stores raw user photos)."""

from __future__ import annotations

from datetime import datetime
from typing import Optional

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class VirtualTryOnJob(Base):
    __tablename__ = "virtual_tryon_jobs"
    __table_args__ = (
        CheckConstraint(
            "status IN ('processing', 'completed', 'failed')",
            name="ck_tryon_status_valid",
        ),
        CheckConstraint(
            "garment_category IN ('auto', 'tops', 'bottoms', 'one-pieces')",
            name="ck_tryon_garment_cat_valid",
        ),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    product_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("products.id", ondelete="SET NULL"), nullable=True, index=True
    )
    product_sku_snapshot: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    product_name_snapshot: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    category_snapshot: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    garment_category: Mapped[str] = mapped_column(
        String(30), default="auto", server_default="auto", nullable=False
    )
    provider: Mapped[str] = mapped_column(String(40), nullable=False)
    model_used: Mapped[str] = mapped_column(String(120), nullable=False)
    status: Mapped[str] = mapped_column(
        String(30), default="processing", server_default="processing", nullable=False, index=True
    )
    consent_external_ai: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="false", nullable=False
    )
    error_code: Mapped[Optional[str]] = mapped_column(String(60), nullable=True)
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    processing_ms: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    expires_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True, index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False, index=True
    )
    completed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
