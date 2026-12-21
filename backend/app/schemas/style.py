"""Pydantic schemas for AI Stylist requests and structured Gemini recommendations."""

from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


def _clean_optional_list(value: Optional[List[str]]) -> Optional[List[str]]:
    if value is None:
        return None
    cleaned: List[str] = []
    seen = set()
    for item in value:
        text = str(item).strip()
        if not text:
            continue
        key = text.lower()
        if key not in seen:
            seen.add(key)
            cleaned.append(text)
    return cleaned or None


class StyleRecommendationRequest(BaseModel):
    # Reject unknown fields (never accept client-supplied user_id, email, etc.)
    model_config = ConfigDict(extra="forbid")

    budget: float = Field(default=5000, gt=0, le=1_000_000)
    style: str = Field(default="Smart Casual", min_length=1, max_length=80)
    occasion: str = Field(default="Dinner", min_length=1, max_length=80)
    gender: Optional[str] = Field(default=None, max_length=30)
    height: Optional[float] = Field(default=None, ge=100, le=250)
    body_shape: Optional[str] = Field(default=None, max_length=50)
    skin_tone: Optional[str] = Field(default=None, max_length=50)
    size: Optional[str] = Field(default=None, max_length=20)
    preferred_colors: Optional[List[str]] = Field(default=None, max_length=20)
    notes: Optional[str] = Field(default=None, max_length=500)

    _normalize_colors = field_validator("preferred_colors")(_clean_optional_list)


class GeminiOutfitSchema(BaseModel):
    """Structured JSON schema validated directly on Google Gemini model output."""

    outfit_title: str = Field(min_length=2, max_length=120)
    outfit_description: str = Field(min_length=10, max_length=1000)
    selected_categories: List[str] = Field(min_length=1, max_length=8)
    color_combination: List[str] = Field(min_length=1, max_length=8)
    styling_explanation: str = Field(min_length=10, max_length=1500)
    estimated_budget: float = Field(ge=0)
    occasion_suitability: str = Field(min_length=5, max_length=500)
    recommended_top_style: Optional[str] = Field(default=None, max_length=120)
    recommended_bottom_style: Optional[str] = Field(default=None, max_length=120)
    recommended_footwear_style: Optional[str] = Field(default=None, max_length=120)
    recommended_product_ids: List[int] = Field(default_factory=list, max_length=8)
    image_analysis_notes: Optional[str] = Field(default=None, max_length=600)


class MatchedCatalogProduct(BaseModel):
    """Real PostgreSQL catalog product attached when matching inventory exists."""

    id: int
    product_id: str
    sku: str
    name: str
    brand: str
    category: str
    price: float
    image: Optional[str] = None
    color: Optional[str] = None
    style: Optional[str] = None
    rating: Optional[float] = None
    affiliate_url: Optional[str] = None
    is_demo: bool = False


class StyleRecommendationResponse(BaseModel):
    outfit_id: str
    look_name: str
    outfit_title: str
    outfit_description: str
    selected_categories: List[str]
    color_combination: List[str]
    styling_explanation: str
    estimated_budget: float
    budget: float
    occasion: str
    occasion_suitability: str
    image_analyzed: bool
    image_analysis_notes: Optional[str] = None
    ai_insights: Dict[str, Any]
    catalog_status: Literal["matched", "no_match", "database_unavailable"]
    products: List[MatchedCatalogProduct] = Field(default_factory=list)
    total: Optional[float] = None
    saving: Optional[float] = None
    model_used: str
    created_at: str
