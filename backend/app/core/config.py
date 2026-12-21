"""Environment-based application configuration for STYLE CULTURE backend."""

from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path
from typing import List, Optional

from dotenv import load_dotenv
from pydantic import BaseModel, Field

# Load backend/.env first if present, then project root .env (without overriding real env vars)
_BACKEND_DIR = Path(__file__).resolve().parents[2]
_ROOT_DIR = _BACKEND_DIR.parent
load_dotenv(_BACKEND_DIR / ".env", override=False)
load_dotenv(_ROOT_DIR / ".env", override=False)


def _parse_origins(raw: Optional[str]) -> List[str]:
    if not raw or not raw.strip():
        return [
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "http://localhost:4173",
            "http://127.0.0.1:4173",
        ]
    return [origin.strip().rstrip("/") for origin in raw.split(",") if origin.strip()]


def _normalize_database_url(raw_url: Optional[str]) -> Optional[str]:
    if not raw_url or not raw_url.strip():
        return None
    url = raw_url.strip()
    if url.startswith("postgres://"):
        return "postgresql+psycopg://" + url[len("postgres://") :]
    if url.startswith("postgresql://"):
        return "postgresql+psycopg://" + url[len("postgresql://") :]
    return url


def _parse_int(name: str, default: int, minimum: int = 1) -> int:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    try:
        value = int(raw.strip())
    except ValueError:
        return default
    return max(minimum, value)


def _parse_bool(name: str, default: bool = False) -> bool:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def _clean_url(raw: Optional[str]) -> Optional[str]:
    if not raw or not raw.strip():
        return None
    return raw.strip().rstrip("/")


def _clean_secret(raw: Optional[str]) -> Optional[str]:
    """Strip accidental surrounding whitespace or quotes from env-injected secrets."""
    if raw is None:
        return None
    cleaned = raw.strip()
    if len(cleaned) >= 2 and cleaned[0] == cleaned[-1] and cleaned[0] in {"'", '"'}:
        cleaned = cleaned[1:-1].strip()
    return cleaned or None


class Settings(BaseModel):
    app_name: str = "STYLE CULTURE API"
    app_version: str = "1.0.0"
    environment: str = "development"
    debug: bool = False

    # Database (PostgreSQL)
    database_url: Optional[str] = None
    db_pool_size: int = Field(default=5, ge=1)
    db_max_overflow: int = Field(default=10, ge=0)
    db_pool_timeout: int = Field(default=30, ge=1)
    db_pool_recycle: int = Field(default=1800, ge=60)
    db_echo: bool = False

    # CORS
    cors_origins: List[str] = Field(default_factory=list)
    cors_allow_credentials: bool = True

    # Supabase Auth (JWKS for RS256/ES256, optional legacy HS256 secret)
    supabase_url: Optional[str] = None
    supabase_anon_key: Optional[str] = None
    supabase_jwt_secret: Optional[str] = None

    # External services (configured via env; secrets never hardcoded)
    gemini_api_key: Optional[str] = None
    gemini_model: str = "gemini-3.5-flash-lite"
    gemini_timeout_seconds: int = Field(default=30, ge=5, le=120)
    gemini_max_image_bytes: int = Field(default=5 * 1024 * 1024, ge=102400, le=10 * 1024 * 1024)
    cloudinary_cloud_name: Optional[str] = None
    cloudinary_api_key: Optional[str] = None
    cloudinary_api_secret: Optional[str] = None

    # Razorpay Payments (TEST MODE first; never expose secret to frontend)
    razorpay_key_id: Optional[str] = None
    razorpay_key_secret: Optional[str] = None
    razorpay_webhook_secret: Optional[str] = None
    razorpay_mode: str = "test"

    # Optional SMTP Notifications (leave unset if email provider not configured)
    smtp_host: Optional[str] = None
    smtp_port: int = Field(default=587, ge=1, le=65535)
    smtp_user: Optional[str] = None
    smtp_password: Optional[str] = None
    email_from: Optional[str] = None

    # Optional distributed rate limiting (Upstash Redis REST API) & Cron secret
    upstash_redis_rest_url: Optional[str] = None
    upstash_redis_rest_token: Optional[str] = None
    cron_secret: Optional[str] = None

    # AI Virtual Try-On (FREE Hugging Face ZeroGPU priority; optional paid adapters)
    tryon_provider: str = "auto"
    hf_token: Optional[str] = None
    hf_space_id: Optional[str] = None
    hf_space_url: Optional[str] = None
    hf_tryon_api_name: str = "tryon"
    hf_tryon_timeout_seconds: int = Field(default=120, ge=20, le=240)
    tryon_daily_max_generations: int = Field(default=0, ge=0, le=10000)
    tryon_daily_gpu_seconds_budget: int = Field(default=0, ge=0, le=86400)
    tryon_duplicate_cooldown_seconds: int = Field(default=20, ge=0, le=300)
    fal_api_key: Optional[str] = None
    fal_tryon_model: str = "fal-ai/fashn/tryon/v1.6"
    fashn_api_key: Optional[str] = None
    tryon_mode: str = "balanced"
    tryon_timeout_seconds: int = Field(default=90, ge=15, le=180)
    tryon_max_image_bytes: int = Field(default=5 * 1024 * 1024, ge=102400, le=10 * 1024 * 1024)
    tryon_min_dimension_px: int = Field(default=256, ge=128, le=1024)
    tryon_retention_hours: int = Field(default=24, ge=1, le=168)

    @property
    def hf_resolved_space_url(self) -> Optional[str]:
        if self.hf_space_url:
            return self.hf_space_url.rstrip("/")
        if not self.hf_space_id:
            return None
        raw = self.hf_space_id.strip().strip("/")
        if raw.startswith("https://"):
            return raw.rstrip("/")
        if "/" not in raw:
            return None
        owner, space = raw.split("/", 1)
        slug = f"{owner}-{space}".lower().replace("_", "-").replace(".", "-")
        return f"https://{slug}.hf.space"

    @property
    def is_hf_tryon_configured(self) -> bool:
        return bool(self.hf_resolved_space_url)

    @property
    def is_tryon_configured(self) -> bool:
        pref = (self.tryon_provider or "auto").strip().lower()
        if pref == "huggingface":
            return self.is_hf_tryon_configured
        if pref == "fal_fashn":
            return bool(self.fal_api_key)
        if pref == "fashn_direct":
            return bool(self.fashn_api_key)
        return bool(self.is_hf_tryon_configured or self.fal_api_key or self.fashn_api_key)

    @property
    def is_razorpay_configured(self) -> bool:
        return bool(self.razorpay_key_id and self.razorpay_key_secret)

    @property
    def is_smtp_configured(self) -> bool:
        return bool(self.smtp_host and self.email_from)

    @property
    def is_redis_rate_limit_configured(self) -> bool:
        return bool(self.upstash_redis_rest_url and self.upstash_redis_rest_token)

    @property
    def is_gemini_configured(self) -> bool:
        return bool(self.gemini_api_key)

    @property
    def is_database_configured(self) -> bool:
        return bool(self.database_url)

    @property
    def is_supabase_auth_configured(self) -> bool:
        return bool(self.supabase_url or self.supabase_jwt_secret)

    @property
    def supabase_jwks_url(self) -> Optional[str]:
        if not self.supabase_url:
            return None
        return f"{self.supabase_url}/auth/v1/.well-known/jwks.json"

    @property
    def supabase_issuer(self) -> Optional[str]:
        if not self.supabase_url:
            return None
        return f"{self.supabase_url}/auth/v1"

    @property
    def allow_credentials(self) -> bool:
        # Never pair wildcard origin with credentials (invalid per CORS spec)
        if "*" in self.cors_origins:
            return False
        return self.cors_allow_credentials


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings(
        app_name=os.getenv("APP_NAME", "STYLE CULTURE API"),
        app_version=os.getenv("APP_VERSION", "1.0.0"),
        environment=os.getenv("ENVIRONMENT", "development"),
        debug=_parse_bool("DEBUG", False),
        database_url=_normalize_database_url(os.getenv("DATABASE_URL")),
        db_pool_size=_parse_int("DB_POOL_SIZE", 5, minimum=1),
        db_max_overflow=_parse_int("DB_MAX_OVERFLOW", 10, minimum=0),
        db_pool_timeout=_parse_int("DB_POOL_TIMEOUT", 30, minimum=1),
        db_pool_recycle=_parse_int("DB_POOL_RECYCLE", 1800, minimum=60),
        db_echo=_parse_bool("DB_ECHO", False),
        cors_origins=_parse_origins(os.getenv("CORS_ORIGINS")),
        cors_allow_credentials=_parse_bool("CORS_ALLOW_CREDENTIALS", True),
        supabase_url=_clean_url(os.getenv("SUPABASE_URL")),
        supabase_anon_key=os.getenv("SUPABASE_ANON_KEY") or None,
        supabase_jwt_secret=os.getenv("SUPABASE_JWT_SECRET") or None,
        gemini_api_key=_clean_secret(os.getenv("GEMINI_API_KEY")),
        gemini_model=_clean_secret(os.getenv("GEMINI_MODEL")) or "gemini-3.5-flash-lite",
        gemini_timeout_seconds=_parse_int("GEMINI_TIMEOUT_SECONDS", 30, minimum=5),
        gemini_max_image_bytes=_parse_int(
            "GEMINI_MAX_IMAGE_BYTES", 5 * 1024 * 1024, minimum=102400
        ),
        cloudinary_cloud_name=os.getenv("CLOUDINARY_CLOUD_NAME") or None,
        cloudinary_api_key=os.getenv("CLOUDINARY_API_KEY") or None,
        cloudinary_api_secret=os.getenv("CLOUDINARY_API_SECRET") or None,
        razorpay_key_id=_clean_secret(os.getenv("RAZORPAY_KEY_ID")),
        razorpay_key_secret=_clean_secret(os.getenv("RAZORPAY_KEY_SECRET")),
        razorpay_webhook_secret=_clean_secret(os.getenv("RAZORPAY_WEBHOOK_SECRET")),
        razorpay_mode=(os.getenv("RAZORPAY_MODE", "test").strip().lower() or "test"),
        smtp_host=_clean_secret(os.getenv("SMTP_HOST")),
        smtp_port=_parse_int("SMTP_PORT", 587, minimum=1),
        smtp_user=_clean_secret(os.getenv("SMTP_USER")),
        smtp_password=_clean_secret(os.getenv("SMTP_PASSWORD")),
        email_from=_clean_secret(os.getenv("EMAIL_FROM")),
        upstash_redis_rest_url=_clean_url(os.getenv("UPSTASH_REDIS_REST_URL")),
        upstash_redis_rest_token=_clean_secret(os.getenv("UPSTASH_REDIS_REST_TOKEN")),
        cron_secret=_clean_secret(os.getenv("CRON_SECRET")),
        tryon_provider=(os.getenv("TRYON_PROVIDER", "auto").strip().lower() or "auto"),
        hf_token=_clean_secret(os.getenv("HF_TOKEN")),
        hf_space_id=_clean_secret(os.getenv("HF_SPACE_ID")),
        hf_space_url=_clean_url(os.getenv("HF_SPACE_URL")),
        hf_tryon_api_name=(os.getenv("HF_TRYON_API_NAME", "tryon").strip().lstrip("/") or "tryon"),
        hf_tryon_timeout_seconds=_parse_int("HF_TRYON_TIMEOUT_SECONDS", 120, minimum=20),
        tryon_daily_max_generations=_parse_int("TRYON_DAILY_MAX_GENERATIONS", 0, minimum=0),
        tryon_daily_gpu_seconds_budget=_parse_int("TRYON_DAILY_GPU_SECONDS_BUDGET", 0, minimum=0),
        tryon_duplicate_cooldown_seconds=_parse_int("TRYON_DUPLICATE_COOLDOWN_SECONDS", 20, minimum=0),
        fal_api_key=_clean_secret(os.getenv("FAL_KEY") or os.getenv("FAL_API_KEY")),
        fal_tryon_model=_clean_secret(os.getenv("FAL_TRYON_MODEL")) or "fal-ai/fashn/tryon/v1.6",
        fashn_api_key=_clean_secret(os.getenv("FASHN_API_KEY")),
        tryon_mode=(os.getenv("TRYON_MODE", "balanced").strip().lower() or "balanced"),
        tryon_timeout_seconds=_parse_int("TRYON_TIMEOUT_SECONDS", 90, minimum=15),
        tryon_max_image_bytes=_parse_int("TRYON_MAX_IMAGE_BYTES", 5 * 1024 * 1024, minimum=102400),
        tryon_min_dimension_px=_parse_int("TRYON_MIN_DIMENSION_PX", 256, minimum=128),
        tryon_retention_hours=_parse_int("TRYON_RETENTION_HOURS", 24, minimum=1),
    )
