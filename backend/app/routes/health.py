"""Health check and operational readiness endpoints for STYLE CULTURE API."""

from __future__ import annotations

from fastapi import APIRouter, Response, status

from app.core.config import get_settings
from app.core.rate_limit import get_rate_limiter_backend
from app.db.session import check_database_connection
from app.schemas.common import DatabaseHealthResponse, HealthResponse
from app.services.tryon_providers import get_active_tryon_provider

router = APIRouter(prefix="/api/health", tags=["Health"])


@router.get("", response_model=HealthResponse)
def health_check() -> HealthResponse:
    """Return service liveness metadata without failing if the database is unconfigured."""
    settings = get_settings()
    return HealthResponse(
        status="ok",
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.environment,
        database_configured=settings.is_database_configured,
    )


@router.get("/database", response_model=DatabaseHealthResponse)
def database_health_check(response: Response) -> DatabaseHealthResponse:
    """Return live PostgreSQL connectivity status (HTTP 503 when unconfigured or unreachable)."""
    result = check_database_connection()
    if not result["connected"]:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    return DatabaseHealthResponse(**result)


@router.get("/readiness")
def readiness_check() -> dict[str, object]:
    """Return safe, non-secret service configuration booleans for monitoring.

    Never exposes API keys, passwords, database URLs, or operational counts.
    """
    settings = get_settings()
    db_status = check_database_connection()
    tryon_prov = get_active_tryon_provider()
    return {
        "status": "ok" if db_status["connected"] else "degraded",
        "environment": settings.environment,
        "database_connected": bool(db_status["connected"]),
        "razorpay_configured": settings.is_razorpay_configured,
        "razorpay_mode": settings.razorpay_mode,
        "smtp_configured": settings.is_smtp_configured,
        "redis_rate_limit_configured": settings.is_redis_rate_limit_configured,
        "rate_limiter_backend": get_rate_limiter_backend(),
        "gemini_configured": settings.is_gemini_configured,
        "tryon_configured": tryon_prov is not None,
        "tryon_provider": tryon_prov.name if tryon_prov else None,
        "cron_secret_configured": bool(settings.cron_secret),
    }
