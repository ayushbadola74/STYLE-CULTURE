"""Catalog endpoints backed strictly by PostgreSQL via SQLAlchemy."""

from __future__ import annotations

from decimal import Decimal
from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import String, cast, exists, func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.db.session import get_db
from app.models.catalog import Category, Inventory, Product
from app.models.marketplace import Brand, Collection, CollectionProduct, ProductVariant
from app.schemas.catalog import CategoryResponse, ProductResponse
from app.schemas.common import PaginatedResponse

router = APIRouter(prefix="/api", tags=["Catalog"])

CatalogSort = Literal[
    "recommended", "relevance", "newest", "price-low", "price-high", "popularity", "rating"
]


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
    brand: Optional[str] = Query(default=None, description="Brand name or slug"),
    collection: Optional[str] = Query(default=None, description="Collection slug"),
    min_price: Optional[Decimal] = Query(default=None, ge=0),
    max_price: Optional[Decimal] = Query(default=None, ge=0),
    size: Optional[str] = Query(default=None, max_length=30),
    color: Optional[str] = Query(default=None, max_length=50),
    occasion: Optional[str] = Query(default=None, max_length=50),
    style: Optional[str] = Query(default=None),
    gender: Optional[str] = Query(default=None),
    on_sale: Optional[bool] = Query(default=None),
    in_stock: Optional[bool] = Query(default=None),
    is_trending: Optional[bool] = Query(default=None),
    is_best_seller: Optional[bool] = Query(default=None),
    search: Optional[str] = Query(default=None, min_length=1, max_length=120),
    sort: CatalogSort = Query(default="recommended"),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    page: Optional[int] = Query(default=None, ge=1, description="Optional 1-indexed page"),
    db: Session = Depends(get_db),
) -> PaginatedResponse[ProductResponse]:
    effective_offset = (page - 1) * limit if page is not None else offset
    filters = [Product.is_active.is_(True)]

    if category and category.strip().lower() not in {"view all", "all"}:
        cat_value = category.strip().lower()
        matched_cats = list(
            db.scalars(
                select(Category).where(
                    (func.lower(Category.name) == cat_value)
                    | (func.lower(Category.slug) == cat_value)
                )
            ).all()
        )
        if matched_cats:
            target_ids = {c.id for c in matched_cats}
            child_ids = list(
                db.scalars(
                    select(Category.id).where(
                        Category.parent_id.in_(target_ids),
                        Category.is_active.is_(True),
                    )
                ).all()
            )
            target_ids.update(child_ids)
            filters.append(Product.category_id.in_(target_ids))
        else:
            filters.append(
                (func.lower(Category.name) == cat_value)
                | (func.lower(Category.slug) == cat_value)
            )
    if brand and brand.strip().lower() not in {"all", "view all"}:
        brand_value = brand.strip().lower()
        brand_match = func.lower(Product.brand) == brand_value
        brand_rel_exists = exists(
            select(1).where(
                Brand.id == Product.brand_id,
                (func.lower(Brand.slug) == brand_value) | (func.lower(Brand.name) == brand_value),
            )
        )
        filters.append(or_(brand_match, brand_rel_exists))
    if collection and collection.strip().lower() not in {"all", "view all"}:
        coll_slug = collection.strip().lower()
        filters.append(
            exists(
                select(1)
                .select_from(CollectionProduct)
                .join(Collection, Collection.id == CollectionProduct.collection_id)
                .where(
                    CollectionProduct.product_id == Product.id,
                    Collection.is_active.is_(True),
                    func.lower(Collection.slug) == coll_slug,
                )
            )
        )
    if min_price is not None:
        filters.append(Product.price >= min_price)
    if max_price is not None:
        filters.append(Product.price <= max_price)
    if style and style.strip().lower() not in {"all", "view all"}:
        filters.append(func.lower(Product.style) == style.strip().lower())
    if gender and gender.strip().lower() not in {"all", "view all"}:
        gender_value = gender.strip().lower()
        filters.append(func.lower(Product.gender).in_([gender_value, "unisex"]))
    if color and color.strip().lower() not in {"all", "view all"}:
        color_term = f"%{color.strip().lower()}%"
        variant_color_exists = exists(
            select(1).where(
                ProductVariant.product_id == Product.id,
                ProductVariant.is_active.is_(True),
                func.lower(func.coalesce(ProductVariant.color, "")).like(color_term),
            )
        )
        filters.append(
            or_(
                func.lower(func.coalesce(Product.color, "")).like(color_term),
                variant_color_exists,
            )
        )
    if size and size.strip().lower() not in {"all", "view all"}:
        size_val = size.strip().lower()
        variant_size_exists = exists(
            select(1).where(
                ProductVariant.product_id == Product.id,
                ProductVariant.is_active.is_(True),
                func.lower(func.coalesce(ProductVariant.size, "")) == size_val,
            )
        )
        inv_size_exists = exists(
            select(1).where(
                Inventory.product_id == Product.id,
                func.lower(Inventory.size) == size_val,
            )
        )
        json_size_match = func.lower(cast(Product.sizes, String)).like(f'%"{size_val}"%')
        filters.append(or_(variant_size_exists, inv_size_exists, json_size_match))
    if occasion and occasion.strip().lower() not in {"all", "view all"}:
        occ_val = occasion.strip().lower()
        # Matches JSON string array elements case-insensitively on both PostgreSQL and SQLite
        filters.append(func.lower(cast(Product.occasions, String)).like(f'%"{occ_val}"%'))
    if on_sale is True:
        filters.append(Product.discount_percentage > 0)
    if in_stock is True:
        has_variant_stock = exists(
            select(1).where(
                ProductVariant.product_id == Product.id,
                ProductVariant.is_active.is_(True),
                ProductVariant.stock_quantity > 0,
            )
        )
        has_inv_stock = exists(
            select(1).where(
                Inventory.product_id == Product.id,
                Inventory.quantity_available > 0,
            )
        )
        filters.append(or_(has_variant_stock, has_inv_stock))
    if is_trending is not None:
        filters.append(Product.is_trending.is_(is_trending))
    if is_best_seller is not None:
        filters.append(Product.is_best_seller.is_(is_best_seller))
    if search and search.strip():
        term = f"%{search.strip().lower()}%"
        filters.append(
            func.lower(Product.name).like(term)
            | func.lower(Product.brand).like(term)
            | func.lower(Product.sku).like(term)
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
    elif sort == "popularity":
        order_clauses = (
            Product.popularity_score.desc(),
            Product.is_best_seller.desc(),
            Product.rating.desc().nulls_last(),
            Product.id.asc(),
        )
    elif sort == "newest":
        order_clauses = (Product.created_at.desc(), Product.id.desc())
    elif sort == "relevance" and search and search.strip():
        exact_prefix = f"{search.strip().lower()}%"
        relevance_score = (
            func.lower(Product.name).like(exact_prefix).desc(),
            Product.popularity_score.desc(),
            Product.created_at.desc(),
            Product.id.asc(),
        )
        order_clauses = relevance_score
    else:
        order_clauses = (
            Product.is_featured.desc(),
            Product.popularity_score.desc(),
            Product.created_at.desc(),
            Product.id.asc(),
        )

    items_stmt = (
        select(Product)
        .join(Category, Product.category_id == Category.id)
        .options(
            joinedload(Product.category),
            joinedload(Product.images),
            joinedload(Product.variants),
            joinedload(Product.inventory_items),
        )
        .where(*filters)
        .order_by(*order_clauses)
        .limit(limit)
        .offset(effective_offset)
    )
    products = list(db.scalars(items_stmt).unique().all())

    return PaginatedResponse[ProductResponse](
        items=[ProductResponse.model_validate(product) for product in products],
        total=total,
        limit=limit,
        offset=effective_offset,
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
            joinedload(Product.variants),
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


@router.get("/products/{product_identifier}/related", response_model=List[ProductResponse])
def get_related_products(
    product_identifier: str,
    limit: int = Query(default=4, ge=1, le=12),
    db: Session = Depends(get_db),
) -> List[Product]:
    """Return active related products in the same category or sibling subcategories."""
    base_stmt = select(Product).where(Product.is_active.is_(True))
    if product_identifier.isdigit():
        base_stmt = base_stmt.where(Product.id == int(product_identifier))
    else:
        base_stmt = base_stmt.where(
            (Product.sku == product_identifier) | (Product.external_id == product_identifier)
        )
    base_product = db.scalar(base_stmt)
    if base_product is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product not found",
        )

    related_category_ids = {base_product.category_id}
    base_cat = db.scalar(select(Category).where(Category.id == base_product.category_id))
    if base_cat is not None:
        if base_cat.parent_id is not None:
            sibling_ids = list(
                db.scalars(
                    select(Category.id).where(
                        Category.parent_id == base_cat.parent_id,
                        Category.is_active.is_(True),
                    )
                ).all()
            )
            related_category_ids.update(sibling_ids)
        else:
            child_ids = list(
                db.scalars(
                    select(Category.id).where(
                        Category.parent_id == base_cat.id,
                        Category.is_active.is_(True),
                    )
                ).all()
            )
            related_category_ids.update(child_ids)

    stmt = (
        select(Product)
        .options(
            joinedload(Product.category),
            joinedload(Product.images),
            joinedload(Product.variants),
            joinedload(Product.inventory_items),
        )
        .where(
            Product.is_active.is_(True),
            Product.id != base_product.id,
            Product.category_id.in_(related_category_ids),
        )
        .order_by(
            (Product.category_id == base_product.category_id).desc(),
            Product.is_featured.desc(),
            Product.popularity_score.desc(),
            Product.rating.desc().nulls_last(),
            Product.id.asc(),
        )
        .limit(limit)
    )
    return list(db.scalars(stmt).unique().all())
