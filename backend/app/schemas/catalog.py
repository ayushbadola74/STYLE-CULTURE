"""Catalog Pydantic schemas: Category, Product, ProductImage, Inventory."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field


class CategoryBase(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    slug: str = Field(min_length=1, max_length=120)
    description: Optional[str] = None
    parent_id: Optional[int] = None
    is_active: bool = True


class CategoryCreate(CategoryBase):
    pass


class CategoryUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    slug: Optional[str] = Field(default=None, min_length=1, max_length=120)
    description: Optional[str] = None
    parent_id: Optional[int] = None
    is_active: Optional[bool] = None


class CategoryResponse(CategoryBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime
    updated_at: datetime


class ProductImageBase(BaseModel):
    image_url: str = Field(min_length=1, max_length=500)
    alt_text: Optional[str] = Field(default=None, max_length=255)
    is_primary: bool = False
    sort_order: int = Field(default=0, ge=0)


class ProductImageCreate(ProductImageBase):
    pass


class ProductImageResponse(ProductImageBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    product_id: int
    created_at: datetime
    updated_at: datetime


class InventoryBase(BaseModel):
    hub_id: Optional[int] = None
    size: str = Field(default="ONE SIZE", min_length=1, max_length=20)
    quantity_available: int = Field(default=0, ge=0)
    quantity_reserved: int = Field(default=0, ge=0)
    reorder_threshold: int = Field(default=5, ge=0)


class InventoryCreate(InventoryBase):
    product_id: int


class InventoryUpdate(BaseModel):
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
    description: Optional[str] = None
    category_id: int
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
    is_active: bool = True


class ProductCreate(ProductBase):
    images: List[ProductImageCreate] = Field(default_factory=list)


class ProductUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=200)
    brand: Optional[str] = Field(default=None, min_length=1, max_length=120)
    description: Optional[str] = None
    category_id: Optional[int] = None
    price: Optional[Decimal] = Field(default=None, ge=0)
    discount_percentage: Optional[Decimal] = Field(default=None, ge=0, le=100)
    color: Optional[str] = Field(default=None, max_length=50)
    style: Optional[str] = Field(default=None, max_length=80)
    gender: Optional[str] = Field(default=None, max_length=30)
    occasions: Optional[List[str]] = None
    sizes: Optional[List[str]] = None
    rating: Optional[Decimal] = Field(default=None, ge=0, le=5)
    why_suits: Optional[str] = None
    affiliate_url: Optional[str] = Field(default=None, max_length=500)
    is_active: Optional[bool] = None


class ProductResponse(ProductBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    category: Optional[CategoryResponse] = None
    images: List[ProductImageResponse] = Field(default_factory=list)
    inventory_items: List[InventoryResponse] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime
