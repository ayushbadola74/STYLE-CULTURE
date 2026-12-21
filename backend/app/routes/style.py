"""AI styling recommendation endpoint backed by Google GenAI and optional PostgreSQL catalog matching."""

from __future__ import annotations

import datetime
import json
import logging
import uuid
from typing import Any, Dict, List, Optional, Tuple

from fastapi import APIRouter, Depends, HTTPException, Request, UploadFile, status
from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, joinedload

from app.core.auth import AuthenticatedUser, get_optional_current_user
from app.core.config import get_settings
from app.db.session import get_session_factory
from app.models.catalog import Product
from app.models.user import User
from app.schemas.style import (
    MatchedCatalogProduct,
    StyleRecommendationRequest,
    StyleRecommendationResponse,
)
from app.services.budget_optimizer import optimize_outfit_budget
from app.services.gemini_stylist import (
    GeminiStylistError,
    generate_style_recommendation_with_gemini,
    validate_uploaded_image,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/style", tags=["AI Stylist"])


def _serialize_product_for_optimizer(product: Product) -> Dict[str, Any]:
    sorted_imgs = sorted(product.images or [], key=lambda img: img.sort_order)
    primary_image = next(
        (img.image_url for img in sorted_imgs if img.is_primary),
        sorted_imgs[0].image_url if sorted_imgs else None,
    )
    return {
        "id": product.id,
        "product_id": product.external_id or product.sku,
        "sku": product.sku,
        "name": product.name,
        "brand": product.brand,
        "category": product.category.name if product.category else "Uncategorized",
        "price": float(product.price),
        "color": product.color,
        "style": product.style,
        "gender": product.gender,
        "image": primary_image,
        "rating": float(product.rating) if product.rating is not None else None,
        "affiliate_url": product.affiliate_url,
    }


async def _parse_request_and_photo(
    request: Request,
) -> Tuple[StyleRecommendationRequest, Optional[bytes], Optional[str]]:
    content_type = (request.headers.get("content-type") or "").lower()
    settings = get_settings()

    if "multipart/form-data" in content_type:
        form = await request.form()
        raw_prefs = form.get("preferences")
        if raw_prefs is None:
            raw_prefs = "{}"
        if not isinstance(raw_prefs, str):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Field 'preferences' must be a JSON string.",
            )
        try:
            prefs_dict = json.loads(raw_prefs)
        except json.JSONDecodeError as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Field 'preferences' must contain valid JSON.",
            ) from exc

        try:
            prefs = StyleRecommendationRequest.model_validate(prefs_dict)
        except ValidationError as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=exc.errors(),
            ) from exc

        image_bytes: Optional[bytes] = None
        image_mime: Optional[str] = None
        uploaded = form.get("photo")
        if uploaded is not None and hasattr(uploaded, "read") and getattr(uploaded, "filename", None):
            # Read at most max_bytes + 1 so oversized uploads are rejected cleanly
            chunk = await uploaded.read(settings.gemini_max_image_bytes + 1)
            try:
                image_bytes, image_mime = validate_uploaded_image(
                    chunk, uploaded.content_type, settings.gemini_max_image_bytes
                )
            except GeminiStylistError as exc:
                raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

        return prefs, image_bytes, image_mime

    try:
        raw_body = await request.json()
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid JSON request body.",
        ) from exc

    try:
        prefs = StyleRecommendationRequest.model_validate(raw_body)
    except ValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=exc.errors(),
        ) from exc

    return prefs, None, None


def _enrich_with_authenticated_profile(
    preferences: Dict[str, Any], auth_user: Optional[AuthenticatedUser]
) -> Dict[str, Any]:
    """Fill omitted styling preferences from the verified user's PostgreSQL profile."""
    if auth_user is None:
        return preferences
    settings = get_settings()
    if not settings.is_database_configured:
        return preferences

    session_factory = get_session_factory()
    if session_factory is None:
        return preferences

    db: Session = session_factory()
    try:
        user = db.scalar(
            select(User).where(User.supabase_user_id == auth_user.supabase_user_id)
        )
        if user is None:
            return preferences

        merged = dict(preferences)
        if not merged.get("gender") and user.gender:
            merged["gender"] = user.gender
        if merged.get("height") is None and user.height_cm is not None:
            merged["height"] = user.height_cm
        if not merged.get("body_shape") and user.body_shape:
            merged["body_shape"] = user.body_shape
        if not merged.get("skin_tone") and user.skin_tone:
            merged["skin_tone"] = user.skin_tone
        if not merged.get("size") and user.preferred_size:
            merged["size"] = user.preferred_size
        if not merged.get("preferred_colors") and user.preferred_colors:
            merged["preferred_colors"] = user.preferred_colors
        return merged
    except SQLAlchemyError:
        logger.warning("Could not load user profile preferences for styling request.")
        return preferences
    finally:
        db.close()


def _match_catalog_products(
    preferences: Dict[str, Any],
) -> Tuple[str, List[MatchedCatalogProduct], Optional[float], Optional[float]]:
    """
    Match Gemini outfit recommendation strictly against real PostgreSQL catalog rows.
    Never fabricates products when PostgreSQL is unconfigured, unavailable, or empty.
    """
    settings = get_settings()
    if not settings.is_database_configured:
        return "database_unavailable", [], None, None

    session_factory = get_session_factory()
    if session_factory is None:
        return "database_unavailable", [], None, None

    db: Session = session_factory()
    try:
        stmt = (
            select(Product)
            .options(joinedload(Product.category), joinedload(Product.images))
            .where(Product.is_active.is_(True))
        )
        gender = preferences.get("gender")
        if gender and str(gender).strip().lower() in {"men", "women"}:
            stmt = stmt.where(
                func.lower(Product.gender).in_([str(gender).strip().lower(), "unisex"])
            )

        db_products = list(db.scalars(stmt).unique().all())
        if not db_products:
            return "no_match", [], None, None

        serialized = [_serialize_product_for_optimizer(p) for p in db_products]
        outfit = optimize_outfit_budget(
            serialized,
            float(preferences["budget"]),
            str(preferences["style"]),
            str(preferences["occasion"]),
        )
        if not outfit or not outfit.get("products"):
            return "no_match", [], None, None

        matched = [MatchedCatalogProduct.model_validate(item) for item in outfit["products"]]
        total = float(outfit["total"])
        saving = float(preferences["budget"]) - total
        return "matched", matched, total, saving
    except SQLAlchemyError:
        logger.warning("Catalog matching skipped due to database error.")
        return "database_unavailable", [], None, None
    finally:
        db.close()


@router.post("/recommend", response_model=StyleRecommendationResponse)
async def recommend_style(
    request: Request,
    auth_user: Optional[AuthenticatedUser] = Depends(get_optional_current_user),
) -> StyleRecommendationResponse:
    """
    Generate a structured outfit recommendation via Google Gemini (`google-genai` SDK).
    Accepts JSON preferences or multipart/form-data (`preferences` JSON + optional `photo`).
    Never returns fabricated AI recommendations or fake product IDs.
    """
    prefs_model, image_bytes, image_mime = await _parse_request_and_photo(request)
    preferences = _enrich_with_authenticated_profile(prefs_model.model_dump(), auth_user)

    try:
        gemini_result, model_name, image_analyzed = generate_style_recommendation_with_gemini(
            preferences=preferences,
            image_bytes=image_bytes,
            image_mime_type=image_mime,
        )
    except GeminiStylistError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    catalog_status, matched_products, total, saving = _match_catalog_products(preferences)

    return StyleRecommendationResponse(
        outfit_id=f"outfit_{uuid.uuid4().hex[:8]}",
        look_name=gemini_result.outfit_title,
        outfit_title=gemini_result.outfit_title,
        outfit_description=gemini_result.outfit_description,
        selected_categories=gemini_result.selected_categories,
        color_combination=gemini_result.color_combination,
        styling_explanation=gemini_result.styling_explanation,
        estimated_budget=gemini_result.estimated_budget,
        budget=float(preferences["budget"]),
        occasion=str(preferences["occasion"]),
        occasion_suitability=gemini_result.occasion_suitability,
        image_analyzed=image_analyzed,
        image_analysis_notes=gemini_result.image_analysis_notes,
        ai_insights={
            "recommended_colors": gemini_result.color_combination,
            "recommended_top_style": gemini_result.recommended_top_style,
            "recommended_bottom_style": gemini_result.recommended_bottom_style,
            "recommended_footwear_style": gemini_result.recommended_footwear_style,
            "styling_advice": gemini_result.styling_explanation,
        },
        catalog_status=catalog_status,
        products=matched_products,
        total=total,
        saving=saving,
        model_used=model_name,
        created_at=datetime.datetime.now(datetime.timezone.utc).isoformat(),
    )
