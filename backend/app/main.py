"""STYLE CULTURE FastAPI application entrypoint (`app.main:app`)."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

from app.core.config import get_settings
from app.db.session import dispose_engine
from app.routes import (
    admin,
    admin_marketplace,
    admin_orders,
    auth,
    budget,
    catalog,
    commerce,
    health,
    marketplace,
    style,
    tryon,
    users,
)

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    yield
    dispose_engine()


def create_app() -> FastAPI:
    settings = get_settings()

    application = FastAPI(
        title=settings.app_name,
        description="AI-Powered Personalized Fashion Styling Platform API",
        version=settings.app_version,
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=settings.allow_credentials,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @application.exception_handler(SQLAlchemyError)
    async def sqlalchemy_exception_handler(_: Request, exc: SQLAlchemyError) -> JSONResponse:
        logger.exception("Unhandled SQLAlchemy error: %s", exc.__class__.__name__)
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={
                "success": False,
                "detail": "Database operation failed. Please verify database availability.",
                "error_code": exc.__class__.__name__,
            },
        )

    @application.get("/", tags=["Root"])
    def read_root() -> dict[str, str]:
        return {
            "status": "online",
            "brand": "STYLE CULTURE",
            "tagline": "Style that fits you. And your budget.",
            "version": settings.app_version,
        }

    application.include_router(health.router)
    application.include_router(auth.router)
    application.include_router(users.router)
    application.include_router(catalog.router)
    application.include_router(marketplace.router)
    application.include_router(budget.router)
    application.include_router(style.router)
    application.include_router(tryon.router)
    application.include_router(tryon.admin_router)
    application.include_router(admin.router)
    application.include_router(admin_marketplace.router)
    application.include_router(commerce.router)
    application.include_router(admin_orders.router)
    application.include_router(admin_orders.ops_router)

    return application


app = create_app()

if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)
