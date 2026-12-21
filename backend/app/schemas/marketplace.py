"""Pydantic schemas for Brands, Collections, Variants, Homepage Sections, Facets, and Bulk Import."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.catalog import ProductResponse

HomepageSectionType = Literal[
    "banner",
    "featured_collections",
    "new_arrivals",
    "trending",
    "best_sellers",
    "recommended",
    "collection",
]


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


# ---------------------------------------------------------------------------
# BRANDS
# ---------------------------------------------------------------------------


class BrandBase(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    slug: str = Field(min_length=1, max_length=140, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    description: Optional[str] = None
    logo_url: Optional[str] = Field(default=None, max_length=500)
    website_url: Optional[str] = Field(default=None, max_length=500)
    is_active: bool = True

    _norm_slug = field_validator("slug", mode="before")(_clean_slug)
    _check_logo = field_validator("logo_url")(_validate_http_url)
    _check_site = field_validator("website_url")(_validate_http_url)


class BrandCreate(BrandBase):
    model_config = ConfigDict(extra="forbid")


class BrandUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    slug: Optional[str] = Field(
        default=None, min_length=1, max_length=140, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$"
    )
    description: Optional[str] = None
    logo_url: Optional[str] = Field(default=None, max_length=500)
    website_url: Optional[str] = Field(default=None, max_length=500)
    is_active: Optional[bool] = None

    _norm_slug = field_validator("slug", mode="before")(_clean_slug)
    _check_logo = field_validator("logo_url")(_validate_http_url)
    _check_site = field_validator("website_url")(_validate_http_url)


class BrandResponse(BrandBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime
    updated_at: datetime


class AdminBrandResponse(BrandResponse):
    product_count: int = 0


# ---------------------------------------------------------------------------
# COLLECTIONS
# ---------------------------------------------------------------------------


class CollectionBase(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    slug: str = Field(min_length=1, max_length=140, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    description: Optional[str] = None
    banner_url: Optional[str] = Field(default=None, max_length=500)
    display_order: int = Field(default=0, ge=0)
    is_featured: bool = False
    is_active: bool = True

    _norm_slug = field_validator("slug", mode="before")(_clean_slug)
    _check_banner = field_validator("banner_url")(_validate_http_url)


class CollectionCreate(CollectionBase):
    model_config = ConfigDict(extra="forbid")


class CollectionUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    slug: Optional[str] = Field(
        default=None, min_length=1, max_length=140, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$"
    )
    description: Optional[str] = None
    banner_url: Optional[str] = Field(default=None, max_length=500)
    display_order: Optional[int] = Field(default=None, ge=0)
    is_featured: Optional[bool] = None
    is_active: Optional[bool] = None

    _norm_slug = field_validator("slug", mode="before")(_clean_slug)
    _check_banner = field_validator("banner_url")(_validate_http_url)


class CollectionResponse(CollectionBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    product_count: int = 0
    created_at: datetime
    updated_at: datetime


class CollectionProductAssignRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    product_ids: List[int] = Field(min_length=1, max_length=200)
    display_order: int = Field(default=0, ge=0)


class CollectionDetailResponse(BaseModel):
    collection: CollectionResponse
    items: List[ProductResponse] = Field(default_factory=list)
    total: int = 0
    limit: int = 20
    offset: int = 0


# ---------------------------------------------------------------------------
# PRODUCT VARIANTS
# ---------------------------------------------------------------------------


class ProductVariantBase(BaseModel):
    sku: str = Field(min_length=1, max_length=80)
    size: Optional[str] = Field(default=None, max_length=30)
    color: Optional[str] = Field(default=None, max_length=50)
    price: Decimal = Field(ge=0)
    discount_percentage: Decimal = Field(default=Decimal("0.00"), ge=0, le=100)
    stock_quantity: int = Field(default=0, ge=0)
    is_active: bool = True


class ProductVariantCreate(ProductVariantBase):
    model_config = ConfigDict(extra="forbid")


class ProductVariantUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    sku: Optional[str] = Field(default=None, min_length=1, max_length=80)
    size: Optional[str] = Field(default=None, max_length=30)
    color: Optional[str] = Field(default=None, max_length=50)
    price: Optional[Decimal] = Field(default=None, ge=0)
    discount_percentage: Optional[Decimal] = Field(default=None, ge=0, le=100)
    stock_quantity: Optional[int] = Field(default=None, ge=0)
    is_active: Optional[bool] = None


class ProductVariantResponse(ProductVariantBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    product_id: int
    created_at: datetime
    updated_at: datetime


class InventoryUpsertRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    size: str = Field(min_length=1, max_length=20)
    quantity_available: int = Field(ge=0)
    reorder_threshold: int = Field(default=5, ge=0)
    hub_id: Optional[int] = Field(default=None, gt=0)
    variant_id: Optional[int] = Field(default=None, gt=0)


# ---------------------------------------------------------------------------
# HOMEPAGE SECTIONS
# ---------------------------------------------------------------------------


class HomepageSectionBase(BaseModel):
    key: str = Field(min_length=1, max_length=80, pattern=r"^[a-z0-9]+(?:[-_][a-z0-9]+)*$")
    title: str = Field(min_length=1, max_length=160)
    subtitle: Optional[str] = Field(default=None, max_length=300)
    section_type: HomepageSectionType
    collection_id: Optional[int] = Field(default=None, gt=0)
    banner_image_url: Optional[str] = Field(default=None, max_length=500)
    cta_label: Optional[str] = Field(default=None, max_length=80)
    cta_target: Optional[str] = Field(default=None, max_length=160)
    display_order: int = Field(default=0, ge=0)
    item_limit: int = Field(default=8, ge=1, le=24)
    is_active: bool = True

    _norm_key = field_validator("key", mode="before")(_clean_slug)
    _check_banner = field_validator("banner_image_url")(_validate_http_url)


class HomepageSectionCreate(HomepageSectionBase):
    model_config = ConfigDict(extra="forbid")


class HomepageSectionUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Optional[str] = Field(default=None, min_length=1, max_length=160)
    subtitle: Optional[str] = Field(default=None, max_length=300)
    section_type: Optional[HomepageSectionType] = None
    collection_id: Optional[int] = Field(default=None, gt=0)
    banner_image_url: Optional[str] = Field(default=None, max_length=500)
    cta_label: Optional[str] = Field(default=None, max_length=80)
    cta_target: Optional[str] = Field(default=None, max_length=160)
    display_order: Optional[int] = Field(default=None, ge=0)
    item_limit: Optional[int] = Field(default=None, ge=1, le=24)
    is_active: Optional[bool] = None

    _check_banner = field_validator("banner_image_url")(_validate_http_url)


class HomepageSectionResponse(HomepageSectionBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime
    updated_at: datetime


class StorefrontSectionPayload(BaseModel):
    id: int
    key: str
    title: str
    subtitle: Optional[str] = None
    section_type: HomepageSectionType
    banner_image_url: Optional[str] = None
    cta_label: Optional[str] = None
    cta_target: Optional[str] = None
    display_order: int
    collection: Optional[CollectionResponse] = None
    collections: List[CollectionResponse] = Field(default_factory=list)
    products: List[ProductResponse] = Field(default_factory=list)


class StorefrontResponse(BaseModel):
    sections: List[StorefrontSectionPayload] = Field(default_factory=list)
    total_active_products: int = 0
    total_active_collections: int = 0


# ---------------------------------------------------------------------------
# CATALOG FACETS
# ---------------------------------------------------------------------------


class FacetOption(BaseModel):
    label: str
    value: str
    count: int = 0


class CatalogFacetsResponse(BaseModel):
    categories: List[FacetOption] = Field(default_factory=list)
    brands: List[FacetOption] = Field(default_factory=list)
    collections: List[FacetOption] = Field(default_factory=list)
    colors: List[FacetOption] = Field(default_factory=list)
    sizes: List[FacetOption] = Field(default_factory=list)
    occasions: List[FacetOption] = Field(default_factory=list)
    genders: List[FacetOption] = Field(default_factory=list)
    price_min: float = 0.0
    price_max: float = 0.0


# ---------------------------------------------------------------------------
# BULK CSV IMPORT
# ---------------------------------------------------------------------------


class BulkImportRowError(BaseModel):
    row: int
    sku: Optional[str] = None
    field: Optional[str] = None
    message: str


class BulkImportResultResponse(BaseModel):
    mode: Literal["create_only", "upsert"]
    dry_run: bool
    total_rows: int = 0
    created_count: int = 0
    updated_count: int = 0
    skipped_count: int = 0
    error_count: int = 0
    errors: List[BulkImportRowError] = Field(default_factory=list)
    summary: str
