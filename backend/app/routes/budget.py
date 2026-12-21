"""Deterministic Budget Outfit Builder endpoint backed strictly by PostgreSQL."""

from __future__ import annotations

from typing import List, Optional

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.db.session import get_db
from app.models.catalog import Product
from app.schemas.budget import BudgetBuildRequest, BudgetBuildResponse
from app.services.budget_builder import CandidateProduct, build_budget_outfits

router = APIRouter(prefix="/api/budget", tags=["Budget Builder"])


def _to_candidate(product: Product) -> CandidateProduct:
    sorted_imgs = sorted(product.images or [], key=lambda img: img.sort_order)
    primary_img = next(
        (img.image_url for img in sorted_imgs if img.is_primary),
        sorted_imgs[0].image_url if sorted_imgs else None,
    )
    inv_items = product.inventory_items or []
    stock_available: Optional[int] = (
        sum(int(inv.quantity_available) for inv in inv_items) if inv_items else None
    )

    return CandidateProduct(
        id=product.id,
        product_id=product.external_id or product.sku,
        sku=product.sku,
        name=product.name,
        brand=product.brand,
        category=product.category.name if product.category else "Uncategorized",
        category_slug=product.category.slug if product.category else None,
        price=float(product.price),
        currency=product.currency or "INR",
        image=primary_img,
        color=product.color,
        style=product.style,
        gender=product.gender,
        occasions=tuple(product.occasions) if isinstance(product.occasions, list) else (),
        rating=float(product.rating) if product.rating is not None else None,
        stock_available=stock_available,
        affiliate_url=product.affiliate_url,
    )


@router.post("/build", response_model=BudgetBuildResponse)
def build_budget_outfit(
    payload: BudgetBuildRequest,
    db: Session = Depends(get_db),
) -> BudgetBuildResponse:
    """
    Build balanced outfit combinations strictly from active, eligible PostgreSQL products
    within the requested budget. Never creates fake products or ignores database failures.
    """
    stmt = (
        select(Product)
        .options(
            joinedload(Product.category),
            joinedload(Product.images),
            joinedload(Product.inventory_items),
        )
        .where(
            Product.is_active.is_(True),
            Product.price <= payload.budget,
        )
    )

    if payload.gender and payload.gender.strip().lower() in {"men", "women"}:
        stmt = stmt.where(
            func.lower(Product.gender).in_([payload.gender.strip().lower(), "unisex"])
        )

    db_products: List[Product] = list(db.scalars(stmt).unique().all())
    candidates = [_to_candidate(p) for p in db_products]
    return build_budget_outfits(candidates, payload)
