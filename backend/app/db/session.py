"""PostgreSQL SQLAlchemy engine, pooling, session lifecycle, and health checks."""

from __future__ import annotations

import logging
from typing import Any, Dict, Generator, Optional

from fastapi import HTTPException, status
from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings

logger = logging.getLogger(__name__)

_engine: Optional[Engine] = None
_session_factory: Optional[sessionmaker[Session]] = None


def get_engine() -> Optional[Engine]:
    """Lazily initialize and return the pooled SQLAlchemy engine, or None if unconfigured."""
    global _engine, _session_factory

    if _engine is not None:
        return _engine

    settings = get_settings()
    if not settings.database_url:
        return None

    engine_kwargs: Dict[str, Any] = {
        "echo": settings.db_echo,
        "pool_pre_ping": True,
        "future": True,
    }

    # SQLite does not support standard QueuePool sizing flags
    if not settings.database_url.startswith("sqlite"):
        engine_kwargs.update(
            {
                "pool_size": settings.db_pool_size,
                "max_overflow": settings.db_max_overflow,
                "pool_timeout": settings.db_pool_timeout,
                "pool_recycle": settings.db_pool_recycle,
            }
        )

    _engine = create_engine(settings.database_url, **engine_kwargs)
    _session_factory = sessionmaker(
        bind=_engine,
        autocommit=False,
        autoflush=False,
        expire_on_commit=False,
        class_=Session,
    )
    return _engine


def get_session_factory() -> Optional[sessionmaker[Session]]:
    if _session_factory is None:
        get_engine()
    return _session_factory


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a scoped database session with rollback on error."""
    session_factory = get_session_factory()
    if session_factory is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database is not configured. Set DATABASE_URL in your environment.",
        )

    db = session_factory()
    try:
        yield db
    except SQLAlchemyError:
        db.rollback()
        logger.exception("Database transaction failed and was rolled back.")
        raise
    finally:
        db.close()


def dispose_engine() -> None:
    """Dispose the pooled engine on application shutdown."""
    global _engine, _session_factory
    if _engine is not None:
        _engine.dispose()
        _engine = None
        _session_factory = None


def check_database_connection() -> Dict[str, Any]:
    """Run a lightweight connectivity check against PostgreSQL without exposing secrets."""
    settings = get_settings()
    if not settings.is_database_configured:
        return {
            "configured": False,
            "connected": False,
            "status": "unconfigured",
            "dialect": None,
            "detail": "DATABASE_URL is not set. Configure PostgreSQL credentials to enable persistence.",
        }

    try:
        engine = get_engine()
        if engine is None:
            return {
                "configured": False,
                "connected": False,
                "status": "unconfigured",
                "dialect": None,
                "detail": "Database engine could not be initialized.",
            }
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return {
            "configured": True,
            "connected": True,
            "status": "healthy",
            "dialect": engine.dialect.name,
            "detail": "Database connection succeeded.",
        }
    except SQLAlchemyError as exc:
        logger.warning("Database health check failed: %s", exc.__class__.__name__)
        return {
            "configured": True,
            "connected": False,
            "status": "unavailable",
            "dialect": _engine.dialect.name if _engine is not None else None,
            "detail": f"Database connection failed ({exc.__class__.__name__}). Verify DATABASE_URL and PostgreSQL availability.",
        }
    except Exception as exc:  # pragma: no cover - defensive guard for driver errors
        logger.warning("Unexpected database health check error: %s", exc.__class__.__name__)
        return {
            "configured": True,
            "connected": False,
            "status": "error",
            "dialect": None,
            "detail": f"Unexpected database error ({exc.__class__.__name__}).",
        }
