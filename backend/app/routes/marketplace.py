"""Public scalable marketplace routes: brands, collections, facets, and dynamic storefront."""

from __future__ import annotations

from collections import Counter
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.db.session import get_db
from app.models.catalog import Category, Product
from app.models.marketplace import Brand, Collection, CollectionProduct, HomepageSection
from app.schemas.catalog import ProductResponse
from app.schemas.marketplace import (
    BrandResponse,
    CatalogFacetsResponse,
    CollectionDetailResponse,
    CollectionResponse,
    FacetOption,
    StorefrontResponse,
    StorefrontSectionPayload,
)

router = APIRouter(prefix="/api", tags=["Marketplace"])


def _collection_counts(db: Session) -> Dict[int, int]:
    rows = db.execute(
        select(CollectionProduct.collection_id, func.count(CollectionProduct.product_id))
        .join(Product, Product.id == CollectionProduct.product_id)
        .where(Product.is_active.is_(True))
        .group_by(CollectionProduct.collection_id)
    ).all()
    return {int(cid): int(cnt) for cid, cnt in rows}


def _to_collection_response(coll: Collection, counts: Dict[int, int]) -> CollectionResponse:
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


def _product_query_with_relations():
    return (
        select(Product)
        .options(
            joinedload(Product.category),
            joinedload(Product.images),
            joinedload(Product.variants),
            joinedload(Product.inventory_items),
        )
        .where(Product.is_active.is_(True))
    )


@router.get("/brands", response_model=List[BrandResponse])
def list_brands(db: Session = Depends(get_db)) -> List[Brand]:
    stmt = select(Brand).where(Brand.is_active.is_(True)).order_by(Brand.name.asc())
    return list(db.scalars(stmt).all())


@router.get("/collections", response_model=List[CollectionResponse])
def list_collections(
    featured: Optional[bool] = Query(default=None),
    db: Session = Depends(get_db),
) -> List[CollectionResponse]:
    stmt = select(Collection).where(Collection.is_active.is_(True))
    if featured is not None:
        stmt = stmt.where(Collection.is_featured.is_(featured))
    stmt = stmt.order_by(Collection.display_order.asc(), Collection.name.asc())
    collections = list(db.scalars(stmt).all())
    counts = _collection_counts(db)
    return [_to_collection_response(c, counts) for c in collections]


@router.get("/collections/{slug}", response_model=CollectionDetailResponse)
def get_collection_detail(
    slug: str,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> CollectionDetailResponse:
    coll = db.scalar(
        select(Collection).where(
            func.lower(Collection.slug) == slug.strip().lower(),
            Collection.is_active.is_(True),
        )
    )
    if coll is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Collection not found.",
        )

    counts = _collection_counts(db)
    total = counts.get(coll.id, 0)

    items_stmt = (
        _product_query_with_relations()
        .join(CollectionProduct, CollectionProduct.product_id == Product.id)
        .where(CollectionProduct.collection_id == coll.id)
        .order_by(CollectionProduct.display_order.asc(), Product.created_at.desc())
        .limit(limit)
        .offset(offset)
    )
    products = list(db.scalars(items_stmt).unique().all())

    return CollectionDetailResponse(
        collection=_to_collection_response(coll, counts),
        items=[ProductResponse.model_validate(p) for p in products],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/catalog/facets", response_model=CatalogFacetsResponse)
def get_catalog_facets(db: Session = Depends(get_db)) -> CatalogFacetsResponse:
    """Compute live filter facets strictly from active PostgreSQL catalog records."""
    cat_rows = db.execute(
        select(Category.name, Category.slug, func.count(Product.id))
        .join(Product, Product.category_id == Category.id)
        .where(Category.is_active.is_(True), Product.is_active.is_(True))
        .group_by(Category.id, Category.name, Category.slug)
        .order_by(Category.name.asc())
    ).all()
    categories = [FacetOption(label=n, value=s, count=int(c)) for n, s, c in cat_rows]

    brand_rows = db.execute(
        select(Product.brand, func.count(Product.id))
        .where(Product.is_active.is_(True))
        .group_by(Product.brand)
        .order_by(Product.brand.asc())
    ).all()
    brands = [FacetOption(label=b, value=b, count=int(c)) for b, c in brand_rows if b]

    counts = _collection_counts(db)
    coll_rows = list(
        db.scalars(
            select(Collection)
            .where(Collection.is_active.is_(True))
            .order_by(Collection.display_order.asc(), Collection.name.asc())
        ).all()
    )
    collections = [
        FacetOption(label=c.name, value=c.slug, count=counts.get(c.id, 0)) for c in coll_rows
    ]

    price_min, price_max = db.execute(
        select(func.min(Product.price), func.max(Product.price)).where(Product.is_active.is_(True))
    ).one()

    color_rows = db.execute(
        select(Product.color, func.count(Product.id))
        .where(Product.is_active.is_(True), Product.color.is_not(None))
        .group_by(Product.color)
        .order_by(Product.color.asc())
    ).all()
    colors = [FacetOption(label=col, value=col, count=int(cnt)) for col, cnt in color_rows if col]

    gender_rows = db.execute(
        select(Product.gender, func.count(Product.id))
        .where(Product.is_active.is_(True), Product.gender.is_not(None))
        .group_by(Product.gender)
        .order_by(Product.gender.asc())
    ).all()
    genders = [FacetOption(label=g, value=g, count=int(cnt)) for g, cnt in gender_rows if g]

    size_counter: Counter[str] = Counter()
    for sizes_list in db.scalars(
        select(Product.sizes).where(Product.is_active.is_(True), Product.sizes.is_not(None))
    ).all():
        if isinstance(sizes_list, list):
            for sz in sizes_list:
                if isinstance(sz, str) and sz.strip():
                    size_counter[sz.strip()] += 1
    sizes = [FacetOption(label=sz, value=sz, count=cnt) for sz, cnt in sorted(size_counter.items())]

    occasion_counter: Counter[str] = Counter()
    for occ_list in db.scalars(
        select(Product.occasions).where(Product.is_active.is_(True), Product.occasions.is_not(None))
    ).all():
        if isinstance(occ_list, list):
            for occ in occ_list:
                if isinstance(occ, str) and occ.strip():
                    occasion_counter[occ.strip()] += 1
    occasions = [
        FacetOption(label=occ, value=occ, count=cnt)
        for occ, cnt in sorted(occasion_counter.items())
    ]

    return CatalogFacetsResponse(
        categories=categories,
        brands=brands,
        collections=collections,
        colors=colors,
        sizes=sizes,
        occasions=occasions,
        genders=genders,
        price_min=float(price_min or 0),
        price_max=float(price_max or 0),
    )


@router.get("/storefront", response_model=StorefrontResponse)
def get_dynamic_storefront(db: Session = Depends(get_db)) -> StorefrontResponse:
    """
    Return the dynamic homepage layout strictly from PostgreSQL.
    If admins have configured homepage_sections, render them in display_order.
    Otherwise derive default live sections from actual DB products/collections (never hardcoded arrays).
    """
    total_products = int(
        db.scalar(select(func.count(Product.id)).where(Product.is_active.is_(True))) or 0
    )
    total_collections = int(
        db.scalar(select(func.count(Collection.id)).where(Collection.is_active.is_(True))) or 0
    )
    counts = _collection_counts(db)

    configured_sections = list(
        db.scalars(
            select(HomepageSection)
            .where(HomepageSection.is_active.is_(True))
            .order_by(HomepageSection.display_order.asc(), HomepageSection.id.asc())
        ).all()
    )

    payload_sections: List[StorefrontSectionPayload] = []

    if configured_sections:
        for sec in configured_sections:
            sec_payload = StorefrontSectionPayload(
                id=sec.id,
                key=sec.key,
                title=sec.title,
                subtitle=sec.subtitle,
                section_type=sec.section_type,  # type: ignore[arg-type]
                banner_image_url=sec.banner_image_url,
                cta_label=sec.cta_label,
                cta_target=sec.cta_target,
                display_order=sec.display_order,
            )

            if sec.section_type == "featured_collections":
                colls = list(
                    db.scalars(
                        select(Collection)
                        .where(Collection.is_active.is_(True), Collection.is_featured.is_(True))
                        .order_by(Collection.display_order.asc(), Collection.name.asc())
                        .limit(sec.item_limit)
                    ).all()
                )
                sec_payload.collections = [_to_collection_response(c, counts) for c in colls]
            elif sec.section_type == "new_arrivals":
                prods = list(
                    db.scalars(
                        _product_query_with_relations()
                        .order_by(Product.created_at.desc(), Product.id.desc())
                        .limit(sec.item_limit)
                    )
                    .unique()
                    .all()
                )
                sec_payload.products = [ProductResponse.model_validate(p) for p in prods]
            elif sec.section_type == "trending":
                prods = list(
                    db.scalars(
                        _product_query_with_relations()
                        .where(Product.is_trending.is_(True))
                        .order_by(Product.popularity_score.desc(), Product.created_at.desc())
                        .limit(sec.item_limit)
                    )
                    .unique()
                    .all()
                )
                sec_payload.products = [ProductResponse.model_validate(p) for p in prods]
            elif sec.section_type == "best_sellers":
                prods = list(
                    db.scalars(
                        _product_query_with_relations()
                        .where(Product.is_best_seller.is_(True))
                        .order_by(Product.popularity_score.desc(), Product.rating.desc().nulls_last())
                        .limit(sec.item_limit)
                    )
                    .unique()
                    .all()
                )
                sec_payload.products = [ProductResponse.model_validate(p) for p in prods]
            elif sec.section_type == "recommended":
                prods = list(
                    db.scalars(
                        _product_query_with_relations()
                        .order_by(
                            Product.is_featured.desc(),
                            Product.rating.desc().nulls_last(),
                            Product.popularity_score.desc(),
                        )
                        .limit(sec.item_limit)
                    )
                    .unique()
                    .all()
                )
                sec_payload.products = [ProductResponse.model_validate(p) for p in prods]
            elif sec.section_type == "collection" and sec.collection_id is not None:
                coll = db.scalar(
                    select(Collection).where(
                        Collection.id == sec.collection_id, Collection.is_active.is_(True)
                    )
                )
                if coll is not None:
                    sec_payload.collection = _to_collection_response(coll, counts)
                    prods = list(
                        db.scalars(
                            _product_query_with_relations()
                            .join(CollectionProduct, CollectionProduct.product_id == Product.id)
                            .where(CollectionProduct.collection_id == coll.id)
                            .order_by(CollectionProduct.display_order.asc(), Product.created_at.desc())
                            .limit(sec.item_limit)
                        )
                        .unique()
                        .all()
                    )
                    sec_payload.products = [ProductResponse.model_validate(p) for p in prods]

            payload_sections.append(sec_payload)
    else:
        # Automatic DB-backed storefront when no custom sections are saved yet
        featured_colls = list(
            db.scalars(
                select(Collection)
                .where(Collection.is_active.is_(True), Collection.is_featured.is_(True))
                .order_by(Collection.display_order.asc(), Collection.name.asc())
                .limit(8)
            ).all()
        )
        if featured_colls:
            payload_sections.append(
                StorefrontSectionPayload(
                    id=0,
                    key="featured-collections",
                    title="Featured Collections",
                    subtitle="Curated edits from our database",
                    section_type="featured_collections",
                    cta_label="Explore Collections",
                    cta_target="explore",
                    display_order=1,
                    collections=[_to_collection_response(c, counts) for c in featured_colls],
                )
            )

        new_arrivals = list(
            db.scalars(
                _product_query_with_relations()
                .order_by(Product.created_at.desc(), Product.id.desc())
                .limit(8)
            )
            .unique()
            .all()
        )
        if new_arrivals:
            payload_sections.append(
                StorefrontSectionPayload(
                    id=0,
                    key="new-arrivals",
                    title="New Arrivals",
                    subtitle="Latest additions to the catalog",
                    section_type="new_arrivals",
                    cta_label="View All Products",
                    cta_target="catalog",
                    display_order=2,
                    products=[ProductResponse.model_validate(p) for p in new_arrivals],
                )
            )

        trending = list(
            db.scalars(
                _product_query_with_relations()
                .where(Product.is_trending.is_(True))
                .order_by(Product.popularity_score.desc(), Product.created_at.desc())
                .limit(8)
            )
            .unique()
            .all()
        )
        if trending:
            payload_sections.append(
                StorefrontSectionPayload(
                    id=0,
                    key="trending",
                    title="Trending Now",
                    subtitle="Popular styles this season",
                    section_type="trending",
                    cta_label="Shop Trending",
                    cta_target="catalog",
                    display_order=3,
                    products=[ProductResponse.model_validate(p) for p in trending],
                )
            )

    return StorefrontResponse(
        sections=payload_sections,
        total_active_products=total_products,
        total_active_collections=total_collections,
    )
