"""Catalog Pydantic schemas: Category, Product, ProductImage, Inventory, and Admin DTOs."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


def _validate_http_url(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    if not (cleaned.startswith("http://") or cleaned.startswith("https://")):
        raise ValueError("URL must start with http:// or https://.")
    return cleaned


def _clean_slug(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    return value.strip().lower()


def _clean_string_list(value: Optional[List[str]]) -> Optional[List[str]]:
    if value is None:
        return None
    cleaned: List[str] = []
    seen = set()
    for item in value:
        s = str(item).strip()
        if not s:
            continue
        key = s.lower()
        if key not in seen:
            seen.add(key)
            cleaned.append(s)
    return cleaned


class CategoryBase(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    slug: str = Field(min_length=1, max_length=120, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    description: Optional[str] = None
    parent_id: Optional[int] = Field(default=None, gt=0)
    is_active: bool = True

    _normalize_slug = field_validator("slug", mode="before")(_clean_slug)


class CategoryCreate(CategoryBase):
    model_config = ConfigDict(extra="forbid")


class CategoryUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    slug: Optional[str] = Field(
        default=None, min_length=1, max_length=120, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$"
    )
    description: Optional[str] = None
    parent_id: Optional[int] = Field(default=None, gt=0)
    is_active: Optional[bool] = None

    _normalize_slug = field_validator("slug", mode="before")(_clean_slug)


class CategoryResponse(CategoryBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime
    updated_at: datetime


class AdminCategoryResponse(CategoryResponse):
    product_count: int = 0
    child_count: int = 0


class ProductImageBase(BaseModel):
    image_url: str = Field(min_length=8, max_length=500)
    alt_text: Optional[str] = Field(default=None, max_length=255)
    is_primary: bool = False
    sort_order: int = Field(default=0, ge=0)

    _check_url = field_validator("image_url")(_validate_http_url)


class ProductImageCreate(ProductImageBase):
    model_config = ConfigDict(extra="forbid")


class ProductImageUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    image_url: Optional[str] = Field(default=None, min_length=8, max_length=500)
    alt_text: Optional[str] = Field(default=None, max_length=255)
    is_primary: Optional[bool] = None
    sort_order: Optional[int] = Field(default=None, ge=0)

    _check_url = field_validator("image_url")(_validate_http_url)


class ProductImageResponse(ProductImageBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    product_id: int
    created_at: datetime
    updated_at: datetime


class InventoryBase(BaseModel):
    hub_id: Optional[int] = None
    variant_id: Optional[int] = None
    size: str = Field(default="ONE SIZE", min_length=1, max_length=20)
    quantity_available: int = Field(default=0, ge=0)
    quantity_reserved: int = Field(default=0, ge=0)
    reorder_threshold: int = Field(default=5, ge=0)


class InventoryCreate(InventoryBase):
    product_id: int


class InventoryUpdate(BaseModel):
    variant_id: Optional[int] = Field(default=None, gt=0)
    quantity_available: Optional[int] = Field(default=None, ge=0)
    quantity_reserved: Optional[int] = Field(default=None, ge=0)
    reorder_threshold: Optional[int] = Field(default=None, ge=0)


class InventoryResponse(InventoryBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    product_id: int
    created_at: datetime
    updated_at: datetime


class ProductBase(BaseModel):
    sku: str = Field(min_length=1, max_length=64)
    external_id: Optional[str] = Field(default=None, max_length=64)
    name: str = Field(min_length=1, max_length=200)
    brand: str = Field(min_length=1, max_length=120)
    brand_id: Optional[int] = Field(default=None, gt=0)
    description: Optional[str] = None
    specifications: Optional[dict] = None
    category_id: int = Field(gt=0)
    price: Decimal = Field(ge=0)
    currency: str = Field(default="INR", min_length=3, max_length=3)
    discount_percentage: Decimal = Field(default=Decimal("0.00"), ge=0, le=100)
    color: Optional[str] = Field(default=None, max_length=50)
    style: Optional[str] = Field(default=None, max_length=80)
    gender: Optional[str] = Field(default=None, max_length=30)
    occasions: Optional[List[str]] = None
    sizes: Optional[List[str]] = None
    rating: Optional[Decimal] = Field(default=None, ge=0, le=5)
    why_suits: Optional[str] = None
    affiliate_url: Optional[str] = Field(default=None, max_length=500)
    is_trending: bool = False
    is_best_seller: bool = False
    is_featured: bool = False
    popularity_score: int = Field(default=0, ge=0)
    is_demo: bool = False
    is_active: bool = True

    _check_affiliate = field_validator("affiliate_url")(_validate_http_url)
    _clean_occasions = field_validator("occasions")(_clean_string_list)
    _clean_sizes = field_validator("sizes")(_clean_string_list)


class ProductCreate(ProductBase):
    model_config = ConfigDict(extra="forbid")

    images: List[ProductImageCreate] = Field(default_factory=list, max_length=20)


class ProductUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    sku: Optional[str] = Field(default=None, min_length=1, max_length=64)
    external_id: Optional[str] = Field(default=None, max_length=64)
    name: Optional[str] = Field(default=None, min_length=1, max_length=200)
    brand: Optional[str] = Field(default=None, min_length=1, max_length=120)
    brand_id: Optional[int] = Field(default=None, gt=0)
    description: Optional[str] = None
    specifications: Optional[dict] = None
    category_id: Optional[int] = Field(default=None, gt=0)
    price: Optional[Decimal] = Field(default=None, ge=0)
    currency: Optional[str] = Field(default=None, min_length=3, max_length=3)
    discount_percentage: Optional[Decimal] = Field(default=None, ge=0, le=100)
    color: Optional[str] = Field(default=None, max_length=50)
    style: Optional[str] = Field(default=None, max_length=80)
    gender: Optional[str] = Field(default=None, max_length=30)
    occasions: Optional[List[str]] = None
    sizes: Optional[List[str]] = None
    rating: Optional[Decimal] = Field(default=None, ge=0, le=5)
    why_suits: Optional[str] = None
    affiliate_url: Optional[str] = Field(default=None, max_length=500)
    is_trending: Optional[bool] = None
    is_best_seller: Optional[bool] = None
    is_featured: Optional[bool] = None
    popularity_score: Optional[int] = Field(default=None, ge=0)
    is_demo: Optional[bool] = None
    is_active: Optional[bool] = None

    _check_affiliate = field_validator("affiliate_url")(_validate_http_url)
    _clean_occasions = field_validator("occasions")(_clean_string_list)
    _clean_sizes = field_validator("sizes")(_clean_string_list)


class ProductVariantSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    sku: str
    size: Optional[str] = None
    color: Optional[str] = None
    price: Decimal
    discount_percentage: Decimal
    stock_quantity: int
    is_active: bool


class ProductResponse(ProductBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    category: Optional[CategoryResponse] = None
    images: List[ProductImageResponse] = Field(default_factory=list)
    variants: List[ProductVariantSummary] = Field(default_factory=list)
    inventory_items: List[InventoryResponse] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


class StatusToggleRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    is_active: bool


class DeleteResultResponse(BaseModel):
    deleted: bool
    id: int
    message: str
