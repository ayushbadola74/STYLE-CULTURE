"""Catalog endpoints backed strictly by PostgreSQL via SQLAlchemy."""

from __future__ import annotations

from decimal import Decimal
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.db.session import get_db
from app.models.catalog import Category, Product
from app.schemas.catalog import CategoryResponse, ProductResponse
from app.schemas.common import PaginatedResponse

router = APIRouter(prefix="/api", tags=["Catalog"])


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
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> PaginatedResponse[ProductResponse]:
    filters = [Product.is_active.is_(True)]

    if category and category.upper() != "VIEW ALL":
        cat_value = category.strip().lower()
        filters.append(
            (func.lower(Category.name) == cat_value) | (func.lower(Category.slug) == cat_value)
        )
    if max_price is not None:
        filters.append(Product.price <= max_price)
    if style:
        filters.append(func.lower(Product.style) == style.strip().lower())
    if gender:
        gender_value = gender.strip().lower()
        filters.append(func.lower(Product.gender).in_([gender_value, "unisex"]))
    if search:
        term = f"%{search.strip().lower()}%"
        filters.append(
            func.lower(Product.name).like(term) | func.lower(Product.brand).like(term)
        )

    count_stmt = (
        select(func.count(Product.id))
        .join(Category, Product.category_id == Category.id)
        .where(*filters)
    )
    total = int(db.scalar(count_stmt) or 0)

    items_stmt = (
        select(Product)
        .join(Category, Product.category_id == Category.id)
        .options(
            joinedload(Product.category),
            joinedload(Product.images),
            joinedload(Product.inventory_items),
        )
        .where(*filters)
        .order_by(Product.created_at.desc(), Product.id.asc())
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
