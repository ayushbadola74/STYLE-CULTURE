"""AI styling recommendation endpoint preserving Gemini and budget optimizer services."""

from __future__ import annotations

import datetime
import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.db.session import get_db
from app.models.catalog import Product
from app.services.budget_optimizer import optimize_outfit_budget
from app.services.gemini_stylist import analyze_user_style_and_photo

router = APIRouter(prefix="/api/style", tags=["AI Stylist"])


class StyleRecommendationRequest(BaseModel):
    budget: float = Field(default=5000, gt=0)
    gender: str = Field(default="Men", max_length=30)
    height: Optional[float] = Field(default=None, ge=100, le=250)
    body_shape: Optional[str] = Field(default="Athletic", max_length=50)
    skin_tone: Optional[str] = Field(default="Wheatish", max_length=50)
    size: Optional[str] = Field(default="M", max_length=20)
    style: str = Field(default="Smart Casual", max_length=80)
    occasion: str = Field(default="Dinner", max_length=80)
    photo_url: Optional[str] = Field(default=None, max_length=500)


def _serialize_product_for_optimizer(product: Product) -> Dict[str, Any]:
    primary_image = next(
        (img.image_url for img in product.images if img.is_primary),
        product.images[0].image_url if product.images else None,
    )
    return {
        "product_id": product.external_id or product.sku,
        "id": product.id,
        "sku": product.sku,
        "name": product.name,
        "brand": product.brand,
        "category": product.category.name if product.category else None,
        "price": float(product.price),
        "color": product.color,
        "style": product.style,
        "occasion": product.occasions or [],
        "gender": product.gender,
        "image": primary_image,
        "sizes": product.sizes or [],
        "rating": float(product.rating) if product.rating is not None else None,
        "whySuits": product.why_suits,
    }


@router.post("/recommend")
def recommend_style(
    payload: StyleRecommendationRequest,
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    """Generate a budget-constrained outfit recommendation from PostgreSQL catalog data."""
    ai_insights = analyze_user_style_and_photo(payload.model_dump(), payload.photo_url)

    stmt = (
        select(Product)
        .options(joinedload(Product.category), joinedload(Product.images))
        .where(Product.is_active.is_(True))
    )
    db_products: List[Product] = list(db.scalars(stmt).unique().all())
    available_products = [_serialize_product_for_optimizer(p) for p in db_products]

    outfit = optimize_outfit_budget(
        available_products, payload.budget, payload.style, payload.occasion
    )
    if not outfit:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"We couldn't create a complete look under ₹{payload.budget:,.0f}. "
                "Try increasing your budget slightly or ensure catalog products are seeded."
            ),
        )

    outfit["ai_insights"] = ai_insights
    outfit["created_at"] = datetime.datetime.now(datetime.timezone.utc).isoformat()
    outfit["outfit_id"] = f"outfit_{uuid.uuid4().hex[:8]}"
    return outfit
