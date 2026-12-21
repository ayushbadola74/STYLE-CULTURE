"""Pydantic schemas for AI Virtual Try-On configuration, usage tracking, generation, and history."""

from __future__ import annotations

from datetime import datetime
from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, Field

TryOnGarmentCategory = Literal["auto", "tops", "bottoms", "one-pieces"]


class TryOnUsageSummary(BaseModel):
    window_hours: int = 24
    generations_completed: int = 0
    generations_failed: int = 0
    quota_exhausted_events: int = 0
    total_measured_gpu_seconds: float = 0.0
    avg_gpu_seconds: Optional[float] = None
    optional_daily_limit: Optional[int] = None
    optional_gpu_seconds_budget: Optional[int] = None
    quota_note: str


class TryOnConfigResponse(BaseModel):
    configured: bool
    provider: Optional[str] = None
    provider_label: Optional[str] = None
    model: Optional[str] = None
    is_free_tier: bool = False
    hf_token_configured: bool = False
    mode: str = "balanced"
    supported_formats: List[str] = Field(default_factory=lambda: ["JPG", "JPEG", "PNG", "WEBP"])
    max_file_size_mb: float = 5.0
    min_dimension_px: int = 256
    retention_hours: int = 24
    requires_auth: bool = True
    requires_consent: bool = True
    privacy_notice: str
    setup_message: Optional[str] = None
    usage: Optional[TryOnUsageSummary] = None


class TryOnProductSummary(BaseModel):
    id: int
    sku: str
    name: str
    brand: str
    category: str
    price: float
    image: Optional[str] = None
    garment_category: TryOnGarmentCategory
    supported: bool = True


class TryOnGenerateResponse(BaseModel):
    job_id: str
    status: Literal["completed"]
    provider: str
    model_used: str
    garment_category: TryOnGarmentCategory
    product: TryOnProductSummary
    result_image_data_url: str
    result_url: str
    result_mime_type: str
    processing_ms: int
    gpu_seconds_measured: float
    expires_at: datetime
    privacy_note: str


class TryOnJobHistoryItem(BaseModel):
    job_id: str
    product_id: Optional[int] = None
    product_sku_snapshot: Optional[str] = None
    product_name_snapshot: Optional[str] = None
    category_snapshot: Optional[str] = None
    garment_category: str
    provider: str
    model_used: str
    status: str
    error_code: Optional[str] = None
    error_message: Optional[str] = None
    processing_ms: Optional[int] = None
    expires_at: Optional[datetime] = None
    created_at: datetime
    completed_at: Optional[datetime] = None


class AdminTryOnUsageResponse(BaseModel):
    provider_configured: bool
    active_provider: Optional[str] = None
    last_24h: TryOnUsageSummary
    last_7d_completed: int = 0
    last_7d_failed: int = 0
    by_provider_24h: Dict[str, int] = Field(default_factory=dict)
    by_status_24h: Dict[str, int] = Field(default_factory=dict)
    recent_jobs: List[TryOnJobHistoryItem] = Field(default_factory=list)
