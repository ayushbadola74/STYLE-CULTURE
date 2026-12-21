"""Protected Admin Marketplace routes: Brands, Collections, Variants, Inventory, Homepage, Bulk Import."""

from __future__ import annotations

from typing import Dict, List, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.auth import require_admin
from app.db.session import get_db
from app.models.catalog import Inventory, Product
from app.models.order import DeliveryHub
from app.models.marketplace import (
    Brand,
    Collection,
    CollectionProduct,
    HomepageSection,
    ProductVariant,
)
from app.schemas.catalog import DeleteResultResponse, InventoryResponse, StatusToggleRequest
from app.schemas.marketplace import (
    AdminBrandResponse,
    BrandCreate,
    BrandResponse,
    BrandUpdate,
    BulkImportResultResponse,
    CollectionCreate,
    CollectionProductAssignRequest,
    CollectionResponse,
    CollectionUpdate,
    HomepageSectionCreate,
    HomepageSectionResponse,
    HomepageSectionUpdate,
    InventoryUpsertRequest,
    ProductVariantCreate,
    ProductVariantResponse,
    ProductVariantUpdate,
)
from app.services.csv_import import generate_csv_template, import_products_from_csv

router = APIRouter(
    prefix="/api/admin",
    tags=["Admin Marketplace Management"],
    dependencies=[Depends(require_admin)],
)

_MAX_CSV_BYTES = 10 * 1024 * 1024  # 10 MB


# ---------------------------------------------------------------------------
# BRANDS
# ---------------------------------------------------------------------------


@router.get("/brands", response_model=List[AdminBrandResponse])
def admin_list_brands(db: Session = Depends(get_db)) -> List[AdminBrandResponse]:
    brands = list(db.scalars(select(Brand).order_by(Brand.name.asc())).all())
    counts: Dict[int, int] = dict(
        db.execute(
            select(Product.brand_id, func.count(Product.id))
            .where(Product.brand_id.is_not(None))
            .group_by(Product.brand_id)
        ).all()
    )
    return [
        AdminBrandResponse(
            id=b.id,
            name=b.name,
            slug=b.slug,
            description=b.description,
            logo_url=b.logo_url,
            website_url=b.website_url,
            is_active=b.is_active,
            created_at=b.created_at,
            updated_at=b.updated_at,
            product_count=int(counts.get(b.id, 0)),
        )
        for b in brands
    ]


@router.post("/brands", response_model=BrandResponse, status_code=status.HTTP_201_CREATED)
def admin_create_brand(payload: BrandCreate, db: Session = Depends(get_db)) -> Brand:
    dup = db.scalar(
        select(Brand.id).where(
            (func.lower(Brand.name) == payload.name.strip().lower())
            | (func.lower(Brand.slug) == payload.slug.strip().lower())
        )
    )
    if dup is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="Brand name or slug already exists."
        )
    brand = Brand(**payload.model_dump())
    brand.name = brand.name.strip()
    db.add(brand)
    db.commit()
    db.refresh(brand)
    return brand


@router.put("/brands/{brand_id}", response_model=BrandResponse)
def admin_update_brand(
    brand_id: int, payload: BrandUpdate, db: Session = Depends(get_db)
) -> Brand:
    brand = db.scalar(select(Brand).where(Brand.id == brand_id))
    if brand is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Brand not found.")

    updates = payload.model_dump(exclude_unset=True)
    for field, val in updates.items():
        setattr(brand, field, val)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="Brand name or slug already exists."
        ) from exc
    db.refresh(brand)
    return brand


@router.patch("/brands/{brand_id}/status", response_model=BrandResponse)
def admin_toggle_brand(
    brand_id: int, payload: StatusToggleRequest, db: Session = Depends(get_db)
) -> Brand:
    brand = db.scalar(select(Brand).where(Brand.id == brand_id))
    if brand is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Brand not found.")
    brand.is_active = payload.is_active
    db.commit()
    db.refresh(brand)
    return brand


@router.delete("/brands/{brand_id}", response_model=DeleteResultResponse)
def admin_delete_brand(brand_id: int, db: Session = Depends(get_db)) -> DeleteResultResponse:
    brand = db.scalar(select(Brand).where(Brand.id == brand_id))
    if brand is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Brand not found.")
    prod_count = int(
        db.scalar(select(func.count(Product.id)).where(Product.brand_id == brand_id)) or 0
    )
    if prod_count > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Cannot delete brand linked to {prod_count} product(s). Deactivate it instead.",
        )
    db.delete(brand)
    db.commit()
    return DeleteResultResponse(deleted=True, id=brand_id, message="Brand deleted successfully.")


# ---------------------------------------------------------------------------
# COLLECTIONS
# ---------------------------------------------------------------------------


def _collection_product_counts(db: Session) -> Dict[int, int]:
    return {
        int(cid): int(cnt)
        for cid, cnt in db.execute(
            select(CollectionProduct.collection_id, func.count(CollectionProduct.product_id)).group_by(
                CollectionProduct.collection_id
            )
        ).all()
    }


@router.get("/collections", response_model=List[CollectionResponse])
def admin_list_collections(db: Session = Depends(get_db)) -> List[CollectionResponse]:
    colls = list(
        db.scalars(
            select(Collection).order_by(Collection.display_order.asc(), Collection.name.asc())
        ).all()
    )
    counts = _collection_product_counts(db)
    return [
        CollectionResponse(
            id=c.id,
            name=c.name,
            slug=c.slug,
            description=c.description,
            banner_url=c.banner_url,
            display_order=c.display_order,
            is_featured=c.is_featured,
            is_active=c.is_active,
            product_count=counts.get(c.id, 0),
            created_at=c.created_at,
            updated_at=c.updated_at,
        )
        for c in colls
    ]


@router.post("/collections", response_model=CollectionResponse, status_code=status.HTTP_201_CREATED)
def admin_create_collection(
    payload: CollectionCreate, db: Session = Depends(get_db)
) -> CollectionResponse:
    dup = db.scalar(
        select(Collection.id).where(
            (func.lower(Collection.name) == payload.name.strip().lower())
            | (func.lower(Collection.slug) == payload.slug.strip().lower())
        )
    )
    if dup is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Collection name or slug already exists.",
        )
    coll = Collection(**payload.model_dump())
    coll.name = coll.name.strip()
    db.add(coll)
    db.commit()
    db.refresh(coll)
    return CollectionResponse(
        id=coll.id,
        name=coll.name,
        slug=coll.slug,
        description=coll.description,
        banner_url=coll.banner_url,
        display_order=coll.display_order,
        is_featured=coll.is_featured,
        is_active=coll.is_active,
        product_count=0,
        created_at=coll.created_at,
        updated_at=coll.updated_at,
    )


@router.put("/collections/{collection_id}", response_model=CollectionResponse)
def admin_update_collection(
    collection_id: int, payload: CollectionUpdate, db: Session = Depends(get_db)
) -> CollectionResponse:
    coll = db.scalar(select(Collection).where(Collection.id == collection_id))
    if coll is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Collection not found.")
    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(coll, field, val)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Collection name or slug already exists.",
        ) from exc
    db.refresh(coll)
    counts = _collection_product_counts(db)
    return CollectionResponse(
        id=coll.id,
        name=coll.name,
        slug=coll.slug,
        description=coll.description,
        banner_url=coll.banner_url,
        display_order=coll.display_order,
        is_featured=coll.is_featured,
        is_active=coll.is_active,
        product_count=counts.get(coll.id, 0),
        created_at=coll.created_at,
        updated_at=coll.updated_at,
    )


@router.patch("/collections/{collection_id}/status", response_model=CollectionResponse)
def admin_toggle_collection(
    collection_id: int, payload: StatusToggleRequest, db: Session = Depends(get_db)
) -> CollectionResponse:
    coll = db.scalar(select(Collection).where(Collection.id == collection_id))
    if coll is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Collection not found.")
    coll.is_active = payload.is_active
    db.commit()
    db.refresh(coll)
    counts = _collection_product_counts(db)
    return CollectionResponse(
        id=coll.id,
        name=coll.name,
        slug=coll.slug,
        description=coll.description,
        banner_url=coll.banner_url,
        display_order=coll.display_order,
        is_featured=coll.is_featured,
        is_active=coll.is_active,
        product_count=counts.get(coll.id, 0),
        created_at=coll.created_at,
        updated_at=coll.updated_at,
    )


@router.delete("/collections/{collection_id}", response_model=DeleteResultResponse)
def admin_delete_collection(
    collection_id: int, db: Session = Depends(get_db)
) -> DeleteResultResponse:
    coll = db.scalar(select(Collection).where(Collection.id == collection_id))
    if coll is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Collection not found.")
    db.delete(coll)
    db.commit()
    return DeleteResultResponse(
        deleted=True, id=collection_id, message="Collection deleted successfully."
    )


@router.post("/collections/{collection_id}/products")
def admin_assign_collection_products(
    collection_id: int,
    payload: CollectionProductAssignRequest,
    db: Session = Depends(get_db),
) -> Dict[str, int]:
    coll = db.scalar(select(Collection).where(Collection.id == collection_id))
    if coll is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Collection not found.")

    valid_ids = set(
        db.scalars(select(Product.id).where(Product.id.in_(payload.product_ids))).all()
    )
    existing_links = set(
        db.scalars(
            select(CollectionProduct.product_id).where(
                CollectionProduct.collection_id == collection_id,
                CollectionProduct.product_id.in_(valid_ids),
            )
        ).all()
    )
    added = 0
    for pid in valid_ids:
        if pid in existing_links:
            continue
        db.add(
            CollectionProduct(
                collection_id=collection_id,
                product_id=pid,
                display_order=payload.display_order,
            )
        )
        added += 1
    db.commit()
    return {"assigned": added, "already_linked": len(existing_links)}


@router.delete(
    "/collections/{collection_id}/products/{product_id}",
    response_model=DeleteResultResponse,
)
def admin_remove_collection_product(
    collection_id: int, product_id: int, db: Session = Depends(get_db)
) -> DeleteResultResponse:
    link = db.scalar(
        select(CollectionProduct).where(
            CollectionProduct.collection_id == collection_id,
            CollectionProduct.product_id == product_id,
        )
    )
    if link is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product is not assigned to this collection.",
        )
    db.delete(link)
    db.commit()
    return DeleteResultResponse(
        deleted=True, id=product_id, message="Product removed from collection."
    )


# ---------------------------------------------------------------------------
# PRODUCT VARIANTS & INVENTORY
# ---------------------------------------------------------------------------


@router.get("/products/{product_id}/variants", response_model=List[ProductVariantResponse])
def admin_list_variants(product_id: int, db: Session = Depends(get_db)) -> List[ProductVariant]:
    exists_prod = db.scalar(select(Product.id).where(Product.id == product_id))
    if exists_prod is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found.")
    return list(
        db.scalars(
            select(ProductVariant)
            .where(ProductVariant.product_id == product_id)
            .order_by(ProductVariant.id.asc())
        ).all()
    )


@router.post(
    "/products/{product_id}/variants",
    response_model=ProductVariantResponse,
    status_code=status.HTTP_201_CREATED,
)
def admin_create_variant(
    product_id: int, payload: ProductVariantCreate, db: Session = Depends(get_db)
) -> ProductVariant:
    if db.scalar(select(Product.id).where(Product.id == product_id)) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found.")
    dup = db.scalar(
        select(ProductVariant.id).where(func.lower(ProductVariant.sku) == payload.sku.strip().lower())
    )
    if dup is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Variant SKU '{payload.sku}' already exists.",
        )
    variant = ProductVariant(product_id=product_id, **payload.model_dump())
    variant.sku = variant.sku.strip()
    db.add(variant)
    db.commit()
    db.refresh(variant)
    return variant


@router.put("/variants/{variant_id}", response_model=ProductVariantResponse)
def admin_update_variant(
    variant_id: int, payload: ProductVariantUpdate, db: Session = Depends(get_db)
) -> ProductVariant:
    variant = db.scalar(select(ProductVariant).where(ProductVariant.id == variant_id))
    if variant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Variant not found.")
    updates = payload.model_dump(exclude_unset=True)
    if "sku" in updates and updates["sku"]:
        updates["sku"] = updates["sku"].strip()
    for field, val in updates.items():
        setattr(variant, field, val)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="Variant SKU already exists."
        ) from exc
    db.refresh(variant)
    return variant


@router.delete("/variants/{variant_id}", response_model=DeleteResultResponse)
def admin_delete_variant(variant_id: int, db: Session = Depends(get_db)) -> DeleteResultResponse:
    variant = db.scalar(select(ProductVariant).where(ProductVariant.id == variant_id))
    if variant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Variant not found.")
    db.delete(variant)
    db.commit()
    return DeleteResultResponse(deleted=True, id=variant_id, message="Variant deleted.")


@router.get("/inventory/{product_id}", response_model=List[InventoryResponse])
def admin_list_inventory(product_id: int, db: Session = Depends(get_db)) -> List[Inventory]:
    if db.scalar(select(Product.id).where(Product.id == product_id)) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found.")
    return list(
        db.scalars(
            select(Inventory)
            .where(Inventory.product_id == product_id)
            .order_by(Inventory.hub_id.asc().nulls_first(), Inventory.size.asc())
        ).all()
    )


@router.put("/inventory/{product_id}", response_model=InventoryResponse)
def admin_upsert_inventory(
    product_id: int, payload: InventoryUpsertRequest, db: Session = Depends(get_db)
) -> Inventory:
    if db.scalar(select(Product.id).where(Product.id == product_id)) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Product not found.")

    if payload.hub_id is not None:
        hub_exists = db.scalar(select(DeliveryHub.id).where(DeliveryHub.id == payload.hub_id))
        if hub_exists is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Delivery hub {payload.hub_id} not found.",
            )

    if payload.variant_id is not None:
        variant = db.scalar(select(ProductVariant).where(ProductVariant.id == payload.variant_id))
        if variant is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Variant {payload.variant_id} not found.",
            )
        if variant.product_id != product_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Variant does not belong to the specified product.",
            )

    hub_clause = (
        Inventory.hub_id.is_(None)
        if payload.hub_id is None
        else Inventory.hub_id == payload.hub_id
    )
    inv = db.scalar(
        select(Inventory).where(
            Inventory.product_id == product_id,
            hub_clause,
            func.lower(Inventory.size) == payload.size.strip().lower(),
        )
    )
    if inv is None:
        inv = Inventory(
            product_id=product_id,
            hub_id=payload.hub_id,
            variant_id=payload.variant_id,
            size=payload.size.strip(),
            quantity_available=payload.quantity_available,
            reorder_threshold=payload.reorder_threshold,
        )
        db.add(inv)
    else:
        inv.quantity_available = payload.quantity_available
        inv.reorder_threshold = payload.reorder_threshold
        if payload.variant_id is not None:
            inv.variant_id = payload.variant_id
    db.commit()
    db.refresh(inv)
    return inv


# ---------------------------------------------------------------------------
# HOMEPAGE SECTIONS & BANNERS
# ---------------------------------------------------------------------------


@router.get("/homepage-sections", response_model=List[HomepageSectionResponse])
def admin_list_homepage_sections(db: Session = Depends(get_db)) -> List[HomepageSection]:
    return list(
        db.scalars(
            select(HomepageSection).order_by(
                HomepageSection.display_order.asc(), HomepageSection.id.asc()
            )
        ).all()
    )


@router.post(
    "/homepage-sections",
    response_model=HomepageSectionResponse,
    status_code=status.HTTP_201_CREATED,
)
def admin_create_homepage_section(
    payload: HomepageSectionCreate, db: Session = Depends(get_db)
) -> HomepageSection:
    if db.scalar(select(HomepageSection.id).where(HomepageSection.key == payload.key)) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Homepage section key '{payload.key}' already exists.",
        )
    if payload.collection_id is not None:
        if db.scalar(select(Collection.id).where(Collection.id == payload.collection_id)) is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST, detail="Collection ID does not exist."
            )
    section = HomepageSection(**payload.model_dump())
    db.add(section)
    db.commit()
    db.refresh(section)
    return section


@router.put("/homepage-sections/{section_id}", response_model=HomepageSectionResponse)
def admin_update_homepage_section(
    section_id: int, payload: HomepageSectionUpdate, db: Session = Depends(get_db)
) -> HomepageSection:
    section = db.scalar(select(HomepageSection).where(HomepageSection.id == section_id))
    if section is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Homepage section not found."
        )
    updates = payload.model_dump(exclude_unset=True)
    if updates.get("collection_id") is not None:
        if (
            db.scalar(select(Collection.id).where(Collection.id == updates["collection_id"]))
            is None
        ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST, detail="Collection ID does not exist."
            )
    for field, val in updates.items():
        setattr(section, field, val)
    db.commit()
    db.refresh(section)
    return section


@router.patch("/homepage-sections/{section_id}/status", response_model=HomepageSectionResponse)
def admin_toggle_homepage_section(
    section_id: int, payload: StatusToggleRequest, db: Session = Depends(get_db)
) -> HomepageSection:
    section = db.scalar(select(HomepageSection).where(HomepageSection.id == section_id))
    if section is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Homepage section not found."
        )
    section.is_active = payload.is_active
    db.commit()
    db.refresh(section)
    return section


@router.delete("/homepage-sections/{section_id}", response_model=DeleteResultResponse)
def admin_delete_homepage_section(
    section_id: int, db: Session = Depends(get_db)
) -> DeleteResultResponse:
    section = db.scalar(select(HomepageSection).where(HomepageSection.id == section_id))
    if section is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Homepage section not found."
        )
    db.delete(section)
    db.commit()
    return DeleteResultResponse(
        deleted=True, id=section_id, message="Homepage section deleted."
    )


# ---------------------------------------------------------------------------
# BULK CSV IMPORT
# ---------------------------------------------------------------------------


@router.get("/import/template")
def admin_download_csv_template() -> Response:
    csv_content = generate_csv_template()
    return Response(
        content=csv_content,
        media_type="text/csv",
        headers={
            "Content-Disposition": 'attachment; filename="styleculture_products_template.csv"'
        },
    )


@router.post("/import/products", response_model=BulkImportResultResponse)
async def admin_import_products_csv(
    request: Request,
    mode: Literal["create_only", "upsert"] = Query(default="create_only"),
    dry_run: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> BulkImportResultResponse:
    form = await request.form()
    uploaded = form.get("file")
    if uploaded is None or not hasattr(uploaded, "read"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Upload a CSV file under form field 'file'.",
        )
    content = await uploaded.read(_MAX_CSV_BYTES + 1)
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded CSV file is empty."
        )
    if len(content) > _MAX_CSV_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="CSV file exceeds the 10 MB upload limit.",
        )

    return import_products_from_csv(db, content, mode=mode, dry_run=dry_run)
