"""Health check endpoints for API and PostgreSQL database connectivity."""

from __future__ import annotations

from fastapi import APIRouter, Response, status

from app.core.config import get_settings
from app.db.session import check_database_connection
from app.schemas.common import DatabaseHealthResponse, HealthResponse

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
