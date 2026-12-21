"""Authenticated AI Virtual Try-On API routes backed by real catalog products & replaceable providers.

Prioritizes FREE hosted Hugging Face ZeroGPU (`fashn-ai/fashn-vton-1.5`, Apache-2.0) and tracks
shared rolling 24-hour usage without hardcoding assumed daily generation limits.
"""

from __future__ import annotations

import datetime
import logging
import time
import uuid
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from fastapi.responses import JSONResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.core.auth import AuthenticatedUser, get_current_user, require_admin
from app.core.config import get_settings
from app.core.rate_limit import rate_limit
from app.db.session import get_db
from app.models.catalog import Product
from app.models.tryon import VirtualTryOnJob
from app.schemas.tryon import (
    AdminTryOnUsageResponse,
    TryOnConfigResponse,
    TryOnGarmentCategory,
    TryOnGenerateResponse,
    TryOnJobHistoryItem,
    TryOnProductSummary,
    TryOnUsageSummary,
)
from app.services.tryon_providers import (
    TryOnGenerationInput,
    TryOnProviderError,
    classify_product_for_tryon,
    get_active_tryon_provider,
)
from app.services.tryon_storage import (
    TryOnImageError,
    delete_private_tryon_result,
    download_image_bytes_safely,
    load_private_tryon_result,
    store_private_tryon_result,
    to_data_url,
    validate_tryon_photo,
)
from app.services.user_service import get_or_create_user_profile

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/tryon", tags=["AI Virtual Try-On"])
admin_router = APIRouter(
    prefix="/api/admin/tryon",
    tags=["Admin AI Virtual Try-On"],
    dependencies=[Depends(require_admin)],
)

PRIVACY_NOTICE = (
    "Your uploaded photograph is transmitted securely to our external AI Virtual Try-On host "
    "(e.g., Hugging Face ZeroGPU running open-source FASHN VTON v1.5) solely to generate your preview image. "
    "STYLE CULTURE does not permanently store your original photograph, never publishes uploaded or generated "
    "images publicly, and does not use them for model training. Temporary generated results auto-delete after "
    "the retention window and can be deleted immediately."
)


def _resolve_user(
    auth_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_or_create_user_profile(db, auth_user)


def _primary_product_image(product: Product) -> Optional[str]:
    imgs = sorted(product.images or [], key=lambda i: i.sort_order)
    return next((i.image_url for i in imgs if i.is_primary), imgs[0].image_url if imgs else None)


def _compute_usage_summary(db: Session, *, hours: int = 24) -> TryOnUsageSummary:
    settings = get_settings()
    since = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=hours)
    rows = list(
        db.scalars(select(VirtualTryOnJob).where(VirtualTryOnJob.created_at >= since)).all()
    )
    completed = [r for r in rows if r.status == "completed"]
    failed = [r for r in rows if r.status == "failed"]
    quota_hits = sum(1 for r in failed if r.error_code == "TRYON_QUOTA_EXHAUSTED")
    measured_ms = [int(r.processing_ms) for r in completed if r.processing_ms is not None]
    total_sec = round(sum(measured_ms) / 1000.0, 1)
    avg_sec = round(total_sec / len(measured_ms), 1) if measured_ms else None

    opt_limit = settings.tryon_daily_max_generations or None
    opt_budget = settings.tryon_daily_gpu_seconds_budget or None

    if avg_sec:
        quota_note = (
            f"Shared rolling {hours}h usage: {len(completed)} generation(s), avg {avg_sec:.1f}s measured execution. "
            "Free ZeroGPU quota is shared across the Hugging Face account and resets 24h after first daily use (not unlimited)."
        )
    else:
        quota_note = (
            "Free ZeroGPU quota is shared across the Hugging Face account and resets 24h after first daily use. "
            "No assumed daily generation count is hardcoded; actual GPU seconds are measured per run."
        )

    return TryOnUsageSummary(
        window_hours=hours,
        generations_completed=len(completed),
        generations_failed=len(failed),
        quota_exhausted_events=quota_hits,
        total_measured_gpu_seconds=total_sec,
        avg_gpu_seconds=avg_sec,
        optional_daily_limit=opt_limit,
        optional_gpu_seconds_budget=opt_budget,
        quota_note=quota_note,
    )


def _error_json(status_code: int, detail: str, error_code: str) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={"detail": detail, "error_code": error_code},
    )


@router.get("/config", response_model=TryOnConfigResponse)
def get_tryon_config(db: Session = Depends(get_db)) -> TryOnConfigResponse:
    """Expose safe, non-secret Virtual Try-On readiness, privacy notice & rolling 24h usage."""
    settings = get_settings()
    provider = get_active_tryon_provider()
    configured = provider is not None

    usage_summary: Optional[TryOnUsageSummary] = None
    try:
        usage_summary = _compute_usage_summary(db, hours=24)
    except Exception:
        usage_summary = None

    setup_msg = None
    if not configured:
        setup_msg = (
            "Free Hugging Face ZeroGPU Virtual Try-On Space is not configured on the server yet. "
            "Deploy hf_space_tryon/ to a Hugging Face ZeroGPU Gradio Space and set HF_SPACE_ID + HF_TOKEN "
            "in backend environment variables. Existing Gemini AI Outfit Stylist remains available."
        )

    return TryOnConfigResponse(
        configured=configured,
        provider=provider.name if provider else None,
        provider_label=provider.label if provider else None,
        model=provider.model_name if provider else None,
        is_free_tier=(provider.name == "huggingface") if provider else True,
        hf_token_configured=bool(settings.hf_token),
        mode=settings.tryon_mode,
        supported_formats=["JPG", "JPEG", "PNG", "WEBP"],
        max_file_size_mb=round(settings.tryon_max_image_bytes / (1024 * 1024), 1),
        min_dimension_px=settings.tryon_min_dimension_px,
        retention_hours=settings.tryon_retention_hours,
        requires_auth=True,
        requires_consent=True,
        privacy_notice=PRIVACY_NOTICE,
        setup_message=setup_msg,
        usage=usage_summary,
    )


@router.post(
    "/generate",
    response_model=TryOnGenerateResponse,
    dependencies=[Depends(rate_limit("tryon_generate", max_requests=8, window_seconds=300))],
)
async def generate_virtual_tryon(
    product_id: int = Form(..., gt=0),
    consent_external_ai: bool = Form(False),
    garment_category: TryOnGarmentCategory = Form("auto"),
    photo: UploadFile = File(...),
    user=Depends(_resolve_user),
    db: Session = Depends(get_db),
):
    """Generate a real AI Virtual Try-On image using the user's photo and a real DB product."""
    settings = get_settings()

    if not consent_external_ai:
        return _error_json(
            status.HTTP_400_BAD_REQUEST,
            "Please confirm privacy consent before sending your photograph to the external AI provider.",
            "CONSENT_REQUIRED",
        )

    provider = get_active_tryon_provider()
    if provider is None:
        return _error_json(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "AI Virtual Try-On Space is not configured on the server. Set HF_SPACE_ID and HF_TOKEN in backend environment variables.",
            "TRYON_NOT_CONFIGURED",
        )

    # Shared optional daily soft-caps (only enforced when explicitly configured > 0)
    usage_24h = _compute_usage_summary(db, hours=24)
    if settings.tryon_daily_max_generations > 0 and usage_24h.generations_completed >= settings.tryon_daily_max_generations:
        return _error_json(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "Shared daily Virtual Try-On limit has been reached. Please try again after the 24-hour window resets.",
            "TRYON_QUOTA_EXHAUSTED",
        )
    if (
        settings.tryon_daily_gpu_seconds_budget > 0
        and usage_24h.total_measured_gpu_seconds >= settings.tryon_daily_gpu_seconds_budget
    ):
        return _error_json(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "Shared daily free GPU budget has been reached. Please try again tomorrow.",
            "TRYON_QUOTA_EXHAUSTED",
        )

    # Prevent accidental duplicate rapid clicks for the same user + product
    if settings.tryon_duplicate_cooldown_seconds > 0:
        cooldown_cutoff = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(
            seconds=settings.tryon_duplicate_cooldown_seconds
        )
        recent_same = db.scalar(
            select(VirtualTryOnJob.id).where(
                VirtualTryOnJob.user_id == user.id,
                VirtualTryOnJob.product_id == product_id,
                VirtualTryOnJob.created_at >= cooldown_cutoff,
                VirtualTryOnJob.status.in_(["processing", "completed"]),
            )
        )
        if recent_same is not None:
            return _error_json(
                status.HTTP_429_TOO_MANY_REQUESTS,
                f"You just requested a try-on for this item. Please wait {settings.tryon_duplicate_cooldown_seconds}s before retrying.",
                "TRYON_DUPLICATE_COOLDOWN",
            )

    # Validate uploaded photograph (size, MIME, magic bytes, integrity, resolution)
    raw_bytes = await photo.read(settings.tryon_max_image_bytes + 1)
    try:
        person_bytes, person_mime, _, _ = validate_tryon_photo(
            raw_bytes,
            photo.content_type,
            max_bytes=settings.tryon_max_image_bytes,
            min_dimension_px=settings.tryon_min_dimension_px,
        )
    except TryOnImageError as exc:
        return _error_json(exc.status_code, exc.message, exc.error_code)

    # Strictly validate product against live PostgreSQL (never trust frontend-supplied images/prices)
    product = db.scalars(
        select(Product)
        .options(joinedload(Product.category), joinedload(Product.images))
        .where(Product.id == product_id)
    ).unique().first()
    if product is None or not product.is_active:
        return _error_json(
            status.HTTP_404_NOT_FOUND,
            "Selected product was not found or is currently unavailable.",
            "PRODUCT_NOT_FOUND",
        )

    garment_url = _primary_product_image(product)
    if not garment_url:
        return _error_json(
            status.HTTP_400_BAD_REQUEST,
            "Selected product does not have a product image available for Virtual Try-On.",
            "MISSING_GARMENT_IMAGE",
        )

    cat_name = product.category.name if product.category else "Apparel"
    detected_cat, is_supported = classify_product_for_tryon(cat_name, product.name)
    if not is_supported:
        return _error_json(
            status.HTTP_400_BAD_REQUEST,
            f"Virtual Try-On currently supports apparel (tops, shirts, jackets, trousers, dresses, kurtas, sarees). '{cat_name}' items are not yet supported.",
            "UNSUPPORTED_CATEGORY",
        )

    effective_cat = detected_cat if garment_category == "auto" else garment_category

    # Download garment image securely
    garment_bytes: Optional[bytes] = None
    garment_mime: Optional[str] = None
    try:
        garment_bytes, garment_mime = download_image_bytes_safely(garment_url, timeout_seconds=15.0)
    except TryOnImageError:
        garment_bytes = None
        garment_mime = None

    job_id = f"vto_{uuid.uuid4().hex}"
    job = VirtualTryOnJob(
        id=job_id,
        user_id=user.id,
        product_id=product.id,
        product_sku_snapshot=product.sku,
        product_name_snapshot=product.name,
        category_snapshot=cat_name,
        garment_category=effective_cat,
        provider=provider.name,
        model_used=provider.model_name,
        status="processing",
        consent_external_ai=True,
    )
    db.add(job)
    db.commit()

    started = time.monotonic()
    try:
        output = provider.generate_tryon(
            TryOnGenerationInput(
                person_image_bytes=person_bytes,
                person_mime_type=person_mime,
                garment_image_url=garment_url,
                garment_image_bytes=garment_bytes,
                garment_mime_type=garment_mime,
                garment_category=effective_cat,
                mode=settings.tryon_mode,
            )
        )
    except TryOnProviderError as exc:
        elapsed_ms = int((time.monotonic() - started) * 1000)
        job.status = "failed"
        job.error_code = exc.error_code
        job.error_message = exc.message
        job.processing_ms = elapsed_ms
        job.completed_at = datetime.datetime.now(datetime.timezone.utc)
        db.commit()
        return _error_json(exc.status_code, exc.message, exc.error_code)
    except Exception as exc:
        elapsed_ms = int((time.monotonic() - started) * 1000)
        logger.warning("Unexpected try-on error (%s)", exc.__class__.__name__)
        job.status = "failed"
        job.error_code = "TRYON_INTERNAL_ERROR"
        job.error_message = "Virtual Try-On failed unexpectedly. Please try again."
        job.processing_ms = elapsed_ms
        job.completed_at = datetime.datetime.now(datetime.timezone.utc)
        db.commit()
        return _error_json(
            status.HTTP_502_BAD_GATEWAY,
            "Virtual Try-On failed unexpectedly. Please try again.",
            "TRYON_INTERNAL_ERROR",
        )

    elapsed_ms = int((time.monotonic() - started) * 1000)
    expires_at = store_private_tryon_result(
        job_id=job_id,
        user_id=user.id,
        image_bytes=output.image_bytes,
        mime_type=output.mime_type,
        retention_hours=settings.tryon_retention_hours,
    )

    job.status = "completed"
    job.processing_ms = elapsed_ms
    job.expires_at = expires_at
    job.completed_at = datetime.datetime.now(datetime.timezone.utc)
    db.commit()

    return TryOnGenerateResponse(
        job_id=job_id,
        status="completed",
        provider=output.provider,
        model_used=output.model_used,
        garment_category=effective_cat,
        product=TryOnProductSummary(
            id=product.id,
            sku=product.sku,
            name=product.name,
            brand=product.brand,
            category=cat_name,
            price=float(product.price),
            image=garment_url,
            garment_category=effective_cat,
            supported=True,
        ),
        result_image_data_url=to_data_url(output.image_bytes, output.mime_type),
        result_url=f"/api/tryon/results/{job_id}",
        result_mime_type=output.mime_type,
        processing_ms=elapsed_ms,
        gpu_seconds_measured=round(elapsed_ms / 1000.0, 2),
        expires_at=expires_at,
        privacy_note=(
            f"Original photo discarded after generation. Private temporary copy auto-deletes in "
            f"{settings.tryon_retention_hours}h or immediately when you click Delete Result."
        ),
    )


@router.get("/history", response_model=List[TryOnJobHistoryItem])
def list_my_tryon_history(user=Depends(_resolve_user), db: Session = Depends(get_db)):
    """Return the authenticated user's recent try-on generation metadata (no raw photos)."""
    rows = list(
        db.scalars(
            select(VirtualTryOnJob)
            .where(VirtualTryOnJob.user_id == user.id)
            .order_by(VirtualTryOnJob.created_at.desc())
            .limit(20)
        ).all()
    )
    return [
        TryOnJobHistoryItem(
            job_id=r.id,
            product_id=r.product_id,
            product_sku_snapshot=r.product_sku_snapshot,
            product_name_snapshot=r.product_name_snapshot,
            category_snapshot=r.category_snapshot,
            garment_category=r.garment_category,
            provider=r.provider,
            model_used=r.model_used,
            status=r.status,
            error_code=r.error_code,
            error_message=r.error_message,
            processing_ms=r.processing_ms,
            expires_at=r.expires_at,
            created_at=r.created_at,
            completed_at=r.completed_at,
        )
        for r in rows
    ]


@router.get("/results/{job_id}")
def get_private_tryon_result(job_id: str, user=Depends(_resolve_user), db: Session = Depends(get_db)):
    """Stream a generated try-on image strictly to its authenticated owner."""
    job = db.scalar(select(VirtualTryOnJob).where(VirtualTryOnJob.id == job_id))
    if job is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Result not found.")
    if job.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    try:
        found = load_private_tryon_result(job_id=job_id, user_id=user.id)
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc

    if found is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Temporary generated image has expired or was deleted.",
        )

    img_bytes, mime = found
    return Response(
        content=img_bytes,
        media_type=mime,
        headers={
            "Cache-Control": "private, no-store, max-age=0",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.delete("/results/{job_id}")
def delete_my_tryon_result(job_id: str, user=Depends(_resolve_user), db: Session = Depends(get_db)):
    """Immediately delete the authenticated user's private generated try-on image."""
    job = db.scalar(select(VirtualTryOnJob).where(VirtualTryOnJob.id == job_id))
    if job is None or job.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Result not found.")

    try:
        deleted = delete_private_tryon_result(job_id=job_id, user_id=user.id)
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc

    return {"deleted": True, "file_removed": deleted, "job_id": job_id}


# ---------------------------------------------------------------------------
# ADMIN VISIBILITY: Shared Daily Free GPU Usage & Recent Job Audit
# ---------------------------------------------------------------------------


@admin_router.get("/usage", response_model=AdminTryOnUsageResponse)
def admin_tryon_usage(db: Session = Depends(get_db)) -> AdminTryOnUsageResponse:
    """Admin-only visibility into shared ZeroGPU usage, latency, and error breakdown."""
    provider = get_active_tryon_provider()
    now = datetime.datetime.now(datetime.timezone.utc)
    since_24h = now - datetime.timedelta(hours=24)
    since_7d = now - datetime.timedelta(days=7)

    usage_24h = _compute_usage_summary(db, hours=24)
    last_7d_completed = int(
        db.scalar(
            select(func.count(VirtualTryOnJob.id)).where(
                VirtualTryOnJob.created_at >= since_7d,
                VirtualTryOnJob.status == "completed",
            )
        )
        or 0
    )
    last_7d_failed = int(
        db.scalar(
            select(func.count(VirtualTryOnJob.id)).where(
                VirtualTryOnJob.created_at >= since_7d,
                VirtualTryOnJob.status == "failed",
            )
        )
        or 0
    )

    by_provider: Dict[str, int] = {
        str(k): int(v)
        for k, v in db.execute(
            select(VirtualTryOnJob.provider, func.count(VirtualTryOnJob.id))
            .where(VirtualTryOnJob.created_at >= since_24h)
            .group_by(VirtualTryOnJob.provider)
        ).all()
    }
    by_status: Dict[str, int] = {
        str(k): int(v)
        for k, v in db.execute(
            select(VirtualTryOnJob.status, func.count(VirtualTryOnJob.id))
            .where(VirtualTryOnJob.created_at >= since_24h)
            .group_by(VirtualTryOnJob.status)
        ).all()
    }

    recent = list(
        db.scalars(
            select(VirtualTryOnJob).order_by(VirtualTryOnJob.created_at.desc()).limit(25)
        ).all()
    )
    return AdminTryOnUsageResponse(
        provider_configured=provider is not None,
        active_provider=provider.name if provider else None,
        last_24h=usage_24h,
        last_7d_completed=last_7d_completed,
        last_7d_failed=last_7d_failed,
        by_provider_24h=by_provider,
        by_status_24h=by_status,
        recent_jobs=[
            TryOnJobHistoryItem(
                job_id=r.id,
                product_id=r.product_id,
                product_sku_snapshot=r.product_sku_snapshot,
                product_name_snapshot=r.product_name_snapshot,
                category_snapshot=r.category_snapshot,
                garment_category=r.garment_category,
                provider=r.provider,
                model_used=r.model_used,
                status=r.status,
                error_code=r.error_code,
                error_message=r.error_message,
                processing_ms=r.processing_ms,
                expires_at=r.expires_at,
                created_at=r.created_at,
                completed_at=r.completed_at,
            )
            for r in recent
        ],
    )
