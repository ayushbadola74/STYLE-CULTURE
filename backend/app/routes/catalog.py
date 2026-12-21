"""Catalog endpoints backed strictly by PostgreSQL via SQLAlchemy."""

from __future__ import annotations

from decimal import Decimal
from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.db.session import get_db
from app.models.catalog import Category, Product
from app.schemas.catalog import CategoryResponse, ProductResponse
from app.schemas.common import PaginatedResponse

router = APIRouter(prefix="/api", tags=["Catalog"])

CatalogSort = Literal["recommended", "newest", "price-low", "price-high", "rating"]


@router.get("/categories", response_model=List[CategoryResponse])
def list_categories(db: Session = Depends(get_db)) -> List[Category]:
    stmt = (
        select(Category)
        .where(Category.is_active.is_(True))
        .order_by(Category.name.asc())
    )
    return list(db.scalars(stmt).all())


@router.get("/products", response_model=PaginatedResponse[ProductResponse])
def list_products(
    category: Optional[str] = Query(default=None, description="Category name or slug"),
    max_price: Optional[Decimal] = Query(default=None, ge=0),
    style: Optional[str] = Query(default=None),
    gender: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None, min_length=1, max_length=120),
    sort: CatalogSort = Query(default="recommended"),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> PaginatedResponse[ProductResponse]:
    filters = [Product.is_active.is_(True)]

    if category and category.strip().lower() not in {"view all", "all"}:
        cat_value = category.strip().lower()
        filters.append(
            (func.lower(Category.name) == cat_value) | (func.lower(Category.slug) == cat_value)
        )
    if max_price is not None:
        filters.append(Product.price <= max_price)
    if style and style.strip().lower() not in {"all", "view all"}:
        filters.append(func.lower(Product.style) == style.strip().lower())
    if gender and gender.strip().lower() not in {"all", "view all"}:
        gender_value = gender.strip().lower()
        filters.append(func.lower(Product.gender).in_([gender_value, "unisex"]))
    if search and search.strip():
        term = f"%{search.strip().lower()}%"
        filters.append(
            func.lower(Product.name).like(term)
            | func.lower(Product.brand).like(term)
            | func.lower(func.coalesce(Product.description, "")).like(term)
            | func.lower(Category.name).like(term)
        )

    count_stmt = (
        select(func.count(Product.id))
        .join(Category, Product.category_id == Category.id)
        .where(*filters)
    )
    total = int(db.scalar(count_stmt) or 0)

    if sort == "price-low":
        order_clauses = (Product.price.asc(), Product.id.asc())
    elif sort == "price-high":
        order_clauses = (Product.price.desc(), Product.id.asc())
    elif sort == "rating":
        order_clauses = (Product.rating.desc().nulls_last(), Product.id.asc())
    else:
        # "recommended" and "newest"
        order_clauses = (Product.created_at.desc(), Product.id.asc())

    items_stmt = (
        select(Product)
        .join(Category, Product.category_id == Category.id)
        .options(
            joinedload(Product.category),
            joinedload(Product.images),
            joinedload(Product.inventory_items),
        )
        .where(*filters)
        .order_by(*order_clauses)
        .limit(limit)
        .offset(offset)
    )
    products = list(db.scalars(items_stmt).unique().all())

    return PaginatedResponse[ProductResponse](
        items=[ProductResponse.model_validate(product) for product in products],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/products/{product_identifier}", response_model=ProductResponse)
def get_product_detail(
    product_identifier: str,
    db: Session = Depends(get_db),
) -> Product:
    stmt = (
        select(Product)
        .options(
            joinedload(Product.category),
            joinedload(Product.images),
            joinedload(Product.inventory_items),
        )
        .where(Product.is_active.is_(True))
    )

    if product_identifier.isdigit():
        stmt = stmt.where(Product.id == int(product_identifier))
    else:
        stmt = stmt.where(
            (Product.sku == product_identifier) | (Product.external_id == product_identifier)
        )

    product = db.scalars(stmt).unique().first()
    if product is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product not found",
        )
    return product
