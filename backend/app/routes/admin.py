"""Protected Admin Product, Category, and ProductImage management endpoints."""

from __future__ import annotations

from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.core.auth import require_admin
from app.db.session import get_db
from app.models.catalog import Category, Product, ProductImage
from app.models.order import OrderItem
from app.models.user import User
from app.schemas.catalog import (
    AdminCategoryResponse,
    CategoryCreate,
    CategoryResponse,
    CategoryUpdate,
    DeleteResultResponse,
    ProductCreate,
    ProductImageCreate,
    ProductImageResponse,
    ProductImageUpdate,
    ProductResponse,
    ProductUpdate,
    StatusToggleRequest,
)
from app.schemas.common import PaginatedResponse

router = APIRouter(
    prefix="/api/admin",
    tags=["Admin Catalog Management"],
    dependencies=[Depends(require_admin)],
)

AdminProductSort = Literal["newest", "name", "price-low", "price-high"]


def _get_product_or_404(db: Session, product_id: int) -> Product:
    stmt = (
        select(Product)
        .options(
            joinedload(Product.category),
            joinedload(Product.images),
            joinedload(Product.variants),
            joinedload(Product.inventory_items),
        )
        .where(Product.id == product_id)
    )
    product = db.scalars(stmt).unique().first()
    if product is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product not found.",
        )
    return product


def _get_category_or_404(db: Session, category_id: int) -> Category:
    category = db.scalar(select(Category).where(Category.id == category_id))
    if category is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Category not found.",
        )
    return category


def _ensure_category_exists(db: Session, category_id: int) -> Category:
    category = db.scalar(select(Category).where(Category.id == category_id))
    if category is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Category ID {category_id} does not exist.",
        )
    return category


def _ensure_unique_product_keys(
    db: Session,
    sku: Optional[str] = None,
    external_id: Optional[str] = None,
    exclude_product_id: Optional[int] = None,
) -> None:
    if sku:
        stmt = select(Product.id).where(func.lower(Product.sku) == sku.strip().lower())
        if exclude_product_id is not None:
            stmt = stmt.where(Product.id != exclude_product_id)
        if db.scalar(stmt) is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"A product with SKU '{sku.strip()}' already exists.",
            )
    if external_id:
        stmt = select(Product.id).where(
            func.lower(Product.external_id) == external_id.strip().lower()
        )
        if exclude_product_id is not None:
            stmt = stmt.where(Product.id != exclude_product_id)
        if db.scalar(stmt) is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"A product with external_id '{external_id.strip()}' already exists.",
            )


def _ensure_unique_category_keys(
    db: Session,
    name: Optional[str] = None,
    slug: Optional[str] = None,
    exclude_category_id: Optional[int] = None,
) -> None:
    if name:
        stmt = select(Category.id).where(func.lower(Category.name) == name.strip().lower())
        if exclude_category_id is not None:
            stmt = stmt.where(Category.id != exclude_category_id)
        if db.scalar(stmt) is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"A category named '{name.strip()}' already exists.",
            )
    if slug:
        stmt = select(Category.id).where(func.lower(Category.slug) == slug.strip().lower())
        if exclude_category_id is not None:
            stmt = stmt.where(Category.id != exclude_category_id)
        if db.scalar(stmt) is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"A category with slug '{slug.strip()}' already exists.",
            )


# ---------------------------------------------------------------------------
# PRODUCT MANAGEMENT
# ---------------------------------------------------------------------------


@router.get("/products", response_model=PaginatedResponse[ProductResponse])
def admin_list_products(
    search: Optional[str] = Query(default=None, min_length=1, max_length=120),
    category_id: Optional[int] = Query(default=None, gt=0),
    is_active: Optional[bool] = Query(default=None),
    sort: AdminProductSort = Query(default="newest"),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> PaginatedResponse[ProductResponse]:
    filters = []
    if category_id is not None:
        filters.append(Product.category_id == category_id)
    if is_active is not None:
        filters.append(Product.is_active.is_(is_active))
    if search and search.strip():
        term = f"%{search.strip().lower()}%"
        filters.append(
            func.lower(Product.name).like(term)
            | func.lower(Product.brand).like(term)
            | func.lower(Product.sku).like(term)
        )

    total = int(db.scalar(select(func.count(Product.id)).where(*filters)) or 0)

    if sort == "name":
        order_by = (Product.name.asc(), Product.id.asc())
    elif sort == "price-low":
        order_by = (Product.price.asc(), Product.id.asc())
    elif sort == "price-high":
        order_by = (Product.price.desc(), Product.id.asc())
    else:
        order_by = (Product.created_at.desc(), Product.id.desc())

    stmt = (
        select(Product)
        .options(
            joinedload(Product.category),
            joinedload(Product.images),
            joinedload(Product.variants),
            joinedload(Product.inventory_items),
        )
        .where(*filters)
        .order_by(*order_by)
        .limit(limit)
        .offset(offset)
    )
    items = list(db.scalars(stmt).unique().all())
    return PaginatedResponse[ProductResponse](
        items=[ProductResponse.model_validate(item) for item in items],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/products/{product_id}", response_model=ProductResponse)
def admin_get_product(product_id: int, db: Session = Depends(get_db)) -> Product:
    return _get_product_or_404(db, product_id)


@router.post(
    "/products",
    response_model=ProductResponse,
    status_code=status.HTTP_201_CREATED,
)
def admin_create_product(
    payload: ProductCreate,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> Product:
    _ensure_category_exists(db, payload.category_id)
    _ensure_unique_product_keys(db, sku=payload.sku, external_id=payload.external_id)

    product_data = payload.model_dump(exclude={"images"})
    product_data["sku"] = product_data["sku"].strip()
    product_data["name"] = product_data["name"].strip()
    product_data["brand"] = product_data["brand"].strip()
    product_data["currency"] = product_data["currency"].upper()
    if product_data.get("external_id"):
        product_data["external_id"] = product_data["external_id"].strip()

    product = Product(**product_data)

    primary_assigned = False
    for idx, img in enumerate(payload.images):
        is_primary = bool(img.is_primary and not primary_assigned)
        if is_primary:
            primary_assigned = True
        product.images.append(
            ProductImage(
                image_url=img.image_url,
                alt_text=img.alt_text,
                is_primary=is_primary,
                sort_order=img.sort_order if img.sort_order is not None else idx,
            )
        )
    if product.images and not primary_assigned:
        product.images[0].is_primary = True

    db.add(product)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Product violates a uniqueness or relationship constraint.",
        ) from exc

    return _get_product_or_404(db, product.id)


@router.put("/products/{product_id}", response_model=ProductResponse)
def admin_update_product(
    product_id: int,
    payload: ProductUpdate,
    db: Session = Depends(get_db),
) -> Product:
    product = _get_product_or_404(db, product_id)
    updates = payload.model_dump(exclude_unset=True)

    if "category_id" in updates and updates["category_id"] is not None:
        _ensure_category_exists(db, updates["category_id"])
    if "sku" in updates and updates["sku"] is not None:
        updates["sku"] = updates["sku"].strip()
        _ensure_unique_product_keys(db, sku=updates["sku"], exclude_product_id=product_id)
    if "external_id" in updates:
        if updates["external_id"]:
            updates["external_id"] = updates["external_id"].strip()
            _ensure_unique_product_keys(
                db, external_id=updates["external_id"], exclude_product_id=product_id
            )
        else:
            updates["external_id"] = None
    if "name" in updates and updates["name"] is not None:
        updates["name"] = updates["name"].strip()
    if "brand" in updates and updates["brand"] is not None:
        updates["brand"] = updates["brand"].strip()
    if "currency" in updates and updates["currency"] is not None:
        updates["currency"] = updates["currency"].upper()

    for field, value in updates.items():
        setattr(product, field, value)

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Product update conflicts with existing data.",
        ) from exc

    return _get_product_or_404(db, product_id)


@router.patch("/products/{product_id}/status", response_model=ProductResponse)
def admin_set_product_status(
    product_id: int,
    payload: StatusToggleRequest,
    db: Session = Depends(get_db),
) -> Product:
    product = _get_product_or_404(db, product_id)
    product.is_active = payload.is_active
    db.commit()
    return _get_product_or_404(db, product_id)


@router.delete("/products/{product_id}", response_model=DeleteResultResponse)
def admin_delete_product(product_id: int, db: Session = Depends(get_db)) -> DeleteResultResponse:
    product = _get_product_or_404(db, product_id)

    order_refs = int(
        db.scalar(select(func.count(OrderItem.id)).where(OrderItem.product_id == product_id)) or 0
    )
    if order_refs > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Cannot delete product because it is referenced by {order_refs} order item(s). "
                "Deactivate it instead."
            ),
        )

    db.delete(product)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Product cannot be deleted due to existing references. Deactivate it instead.",
        ) from exc

    return DeleteResultResponse(
        deleted=True,
        id=product_id,
        message="Product deleted successfully.",
    )


# ---------------------------------------------------------------------------
# PRODUCT IMAGE METADATA MANAGEMENT (URL-based; no fabricated cloud storage)
# ---------------------------------------------------------------------------


@router.post(
    "/products/{product_id}/images",
    response_model=ProductImageResponse,
    status_code=status.HTTP_201_CREATED,
)
def admin_add_product_image(
    product_id: int,
    payload: ProductImageCreate,
    db: Session = Depends(get_db),
) -> ProductImage:
    product = _get_product_or_404(db, product_id)

    if payload.is_primary:
        for existing in product.images:
            existing.is_primary = False

    new_img = ProductImage(
        product_id=product_id,
        image_url=payload.image_url,
        alt_text=payload.alt_text,
        is_primary=payload.is_primary or len(product.images) == 0,
        sort_order=payload.sort_order,
    )
    db.add(new_img)
    db.commit()
    db.refresh(new_img)
    return new_img


@router.put(
    "/products/{product_id}/images/{image_id}",
    response_model=ProductImageResponse,
)
def admin_update_product_image(
    product_id: int,
    image_id: int,
    payload: ProductImageUpdate,
    db: Session = Depends(get_db),
) -> ProductImage:
    product = _get_product_or_404(db, product_id)
    target = next((img for img in product.images if img.id == image_id), None)
    if target is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product image not found.",
        )

    updates = payload.model_dump(exclude_unset=True)
    if updates.get("is_primary") is True:
        for img in product.images:
            if img.id != image_id:
                img.is_primary = False

    for field, value in updates.items():
        setattr(target, field, value)

    db.commit()
    db.refresh(target)
    return target


@router.delete(
    "/products/{product_id}/images/{image_id}",
    response_model=DeleteResultResponse,
)
def admin_delete_product_image(
    product_id: int,
    image_id: int,
    db: Session = Depends(get_db),
) -> DeleteResultResponse:
    target = db.scalar(
        select(ProductImage).where(
            ProductImage.id == image_id,
            ProductImage.product_id == product_id,
        )
    )
    if target is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product image not found.",
        )

    was_primary = target.is_primary
    db.delete(target)
    db.flush()

    if was_primary:
        replacement = db.scalar(
            select(ProductImage)
            .where(ProductImage.product_id == product_id)
            .order_by(ProductImage.sort_order.asc(), ProductImage.id.asc())
        )
        if replacement is not None:
            replacement.is_primary = True

    db.commit()
    return DeleteResultResponse(
        deleted=True,
        id=image_id,
        message="Product image deleted successfully.",
    )


# ---------------------------------------------------------------------------
# CATEGORY MANAGEMENT
# ---------------------------------------------------------------------------


@router.get("/categories", response_model=List[AdminCategoryResponse])
def admin_list_categories(db: Session = Depends(get_db)) -> List[AdminCategoryResponse]:
    categories = list(db.scalars(select(Category).order_by(Category.name.asc())).all())
    prod_counts = dict(
        db.execute(
            select(Product.category_id, func.count(Product.id)).group_by(Product.category_id)
        ).all()
    )
    child_counts = dict(
        db.execute(
            select(Category.parent_id, func.count(Category.id))
            .where(Category.parent_id.is_not(None))
            .group_by(Category.parent_id)
        ).all()
    )

    return [
        AdminCategoryResponse(
            id=cat.id,
            name=cat.name,
            slug=cat.slug,
            description=cat.description,
            parent_id=cat.parent_id,
            is_active=cat.is_active,
            created_at=cat.created_at,
            updated_at=cat.updated_at,
            product_count=int(prod_counts.get(cat.id, 0)),
            child_count=int(child_counts.get(cat.id, 0)),
        )
        for cat in categories
    ]


@router.post(
    "/categories",
    response_model=CategoryResponse,
    status_code=status.HTTP_201_CREATED,
)
def admin_create_category(
    payload: CategoryCreate,
    db: Session = Depends(get_db),
) -> Category:
    _ensure_unique_category_keys(db, name=payload.name, slug=payload.slug)
    if payload.parent_id is not None:
        _ensure_category_exists(db, payload.parent_id)

    category = Category(
        name=payload.name.strip(),
        slug=payload.slug.strip().lower(),
        description=payload.description,
        parent_id=payload.parent_id,
        is_active=payload.is_active,
    )
    db.add(category)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Category name or slug already exists.",
        ) from exc

    db.refresh(category)
    return category


@router.put("/categories/{category_id}", response_model=CategoryResponse)
def admin_update_category(
    category_id: int,
    payload: CategoryUpdate,
    db: Session = Depends(get_db),
) -> Category:
    category = _get_category_or_404(db, category_id)
    updates = payload.model_dump(exclude_unset=True)

    if "name" in updates and updates["name"] is not None:
        updates["name"] = updates["name"].strip()
        _ensure_unique_category_keys(db, name=updates["name"], exclude_category_id=category_id)
    if "slug" in updates and updates["slug"] is not None:
        updates["slug"] = updates["slug"].strip().lower()
        _ensure_unique_category_keys(db, slug=updates["slug"], exclude_category_id=category_id)
    if "parent_id" in updates and updates["parent_id"] is not None:
        if updates["parent_id"] == category_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="A category cannot be its own parent.",
            )
        _ensure_category_exists(db, updates["parent_id"])

    for field, value in updates.items():
        setattr(category, field, value)

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Category update conflicts with existing data.",
        ) from exc

    db.refresh(category)
    return category


@router.patch("/categories/{category_id}/status", response_model=CategoryResponse)
def admin_set_category_status(
    category_id: int,
    payload: StatusToggleRequest,
    db: Session = Depends(get_db),
) -> Category:
    category = _get_category_or_404(db, category_id)
    category.is_active = payload.is_active
    db.commit()
    db.refresh(category)
    return category


@router.delete("/categories/{category_id}", response_model=DeleteResultResponse)
def admin_delete_category(category_id: int, db: Session = Depends(get_db)) -> DeleteResultResponse:
    category = _get_category_or_404(db, category_id)

    product_count = int(
        db.scalar(select(func.count(Product.id)).where(Product.category_id == category_id)) or 0
    )
    if product_count > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Cannot delete category because {product_count} product(s) belong to it. "
                "Reassign those products or deactivate the category instead."
            ),
        )

    child_count = int(
        db.scalar(select(func.count(Category.id)).where(Category.parent_id == category_id)) or 0
    )
    if child_count > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Cannot delete category because {child_count} subcategory(ies) reference it. "
                "Reassign them first."
            ),
        )

    db.delete(category)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Category cannot be deleted due to existing relationships.",
        ) from exc

    return DeleteResultResponse(
        deleted=True,
        id=category_id,
        message="Category deleted successfully.",
    )
