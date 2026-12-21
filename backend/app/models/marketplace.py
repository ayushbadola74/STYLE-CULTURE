"""Scalable marketplace SQLAlchemy ORM models: Brand, Collection, ProductVariant, HomepageSection."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING, List, Optional

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin

if TYPE_CHECKING:
    from app.models.catalog import Inventory, Product


class Brand(Base, TimestampMixin):
    __tablename__ = "brands"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False, index=True)
    slug: Mapped[str] = mapped_column(String(140), unique=True, nullable=False, index=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    logo_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    website_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    is_active: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default="true", nullable=False, index=True
    )

    products: Mapped[List["Product"]] = relationship("Product", back_populates="brand_rel")


class Collection(Base, TimestampMixin):
    __tablename__ = "collections"
    __table_args__ = (
        CheckConstraint("display_order >= 0", name="ck_collections_display_order_non_negative"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    slug: Mapped[str] = mapped_column(String(140), unique=True, nullable=False, index=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    banner_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    display_order: Mapped[int] = mapped_column(
        Integer, default=0, server_default="0", nullable=False, index=True
    )
    is_featured: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default="false", nullable=False, index=True
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default="true", nullable=False, index=True
    )

    product_links: Mapped[List["CollectionProduct"]] = relationship(
        "CollectionProduct",
        back_populates="collection",
        cascade="all, delete-orphan",
        order_by="CollectionProduct.display_order",
    )
    homepage_sections: Mapped[List["HomepageSection"]] = relationship(
        "HomepageSection", back_populates="collection"
    )


class CollectionProduct(Base):
    __tablename__ = "collection_products"
    __table_args__ = (
        UniqueConstraint("collection_id", "product_id", name="uq_collection_product"),
        CheckConstraint(
            "display_order >= 0", name="ck_collection_products_display_order_non_negative"
        ),
        Index("ix_collection_products_collection_order", "collection_id", "display_order"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    collection_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("collections.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    product_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("products.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    display_order: Mapped[int] = mapped_column(
        Integer, default=0, server_default="0", nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    collection: Mapped["Collection"] = relationship("Collection", back_populates="product_links")
    product: Mapped["Product"] = relationship("Product", back_populates="collection_links")


class ProductVariant(Base, TimestampMixin):
    __tablename__ = "product_variants"
    __table_args__ = (
        CheckConstraint("price >= 0", name="ck_product_variants_price_non_negative"),
        CheckConstraint(
            "discount_percentage >= 0 AND discount_percentage <= 100",
            name="ck_product_variants_discount_range",
        ),
        CheckConstraint(
            "stock_quantity >= 0", name="ck_product_variants_stock_non_negative"
        ),
        Index("ix_product_variants_product_active", "product_id", "is_active"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    product_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("products.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    sku: Mapped[str] = mapped_column(String(80), unique=True, nullable=False, index=True)
    size: Mapped[Optional[str]] = mapped_column(String(30), nullable=True, index=True)
    color: Mapped[Optional[str]] = mapped_column(String(50), nullable=True, index=True)
    price: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False)
    discount_percentage: Mapped[Decimal] = mapped_column(
        Numeric(5, 2), default=Decimal("0.00"), server_default="0.00", nullable=False
    )
    stock_quantity: Mapped[int] = mapped_column(
        Integer, default=0, server_default="0", nullable=False
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default="true", nullable=False
    )

    product: Mapped["Product"] = relationship("Product", back_populates="variants")
    inventory_items: Mapped[List["Inventory"]] = relationship(
        "Inventory", back_populates="variant"
    )


class HomepageSection(Base, TimestampMixin):
    __tablename__ = "homepage_sections"
    __table_args__ = (
        CheckConstraint(
            "section_type IN ('banner', 'featured_collections', 'new_arrivals', 'trending', 'best_sellers', 'recommended', 'collection')",
            name="ck_homepage_sections_type_valid",
        ),
        CheckConstraint(
            "display_order >= 0", name="ck_homepage_sections_display_order_non_negative"
        ),
        CheckConstraint(
            "item_limit >= 1 AND item_limit <= 24", name="ck_homepage_sections_item_limit_range"
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    key: Mapped[str] = mapped_column(String(80), unique=True, nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    subtitle: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    section_type: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    collection_id: Mapped[Optional[int]] = mapped_column(
        Integer,
        ForeignKey("collections.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    banner_image_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    cta_label: Mapped[Optional[str]] = mapped_column(String(80), nullable=True)
    cta_target: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    display_order: Mapped[int] = mapped_column(
        Integer, default=0, server_default="0", nullable=False, index=True
    )
    item_limit: Mapped[int] = mapped_column(
        Integer, default=8, server_default="8", nullable=False
    )
    is_active: Mapped[bool] = mapped_column(
        Boolean, default=True, server_default="true", nullable=False, index=True
    )

    collection: Mapped[Optional["Collection"]] = relationship(
        "Collection", back_populates="homepage_sections"
    )
