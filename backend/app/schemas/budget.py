"""Pydantic schemas for the deterministic Budget Outfit Builder API."""

from __future__ import annotations

from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


def _clean_string_list(value: Optional[List[str]]) -> Optional[List[str]]:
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


class BudgetBuildRequest(BaseModel):
    # Reject unknown fields (never accept client-supplied user_id or email)
    model_config = ConfigDict(extra="forbid")

    budget: float = Field(gt=0, le=1_000_000, description="Maximum total outfit budget in INR")
    occasion: Optional[str] = Field(default=None, max_length=80)
    style: Optional[str] = Field(default=None, max_length=80)
    gender: Optional[str] = Field(default=None, max_length=30)
    preferred_colors: Optional[List[str]] = Field(default=None, max_length=20)
    required_categories: Optional[List[str]] = Field(default=None, max_length=8)
    variant_offset: int = Field(default=0, ge=0, le=50)

    _clean_colors = field_validator("preferred_colors")(_clean_string_list)
    _clean_categories = field_validator("required_categories")(_clean_string_list)


class BudgetOutfitItem(BaseModel):
    id: int
    product_id: str
    sku: str
    name: str
    brand: str
    category: str
    category_slug: Optional[str] = None
    slot: str
    price: float = Field(ge=0)
    currency: str = "INR"
    image: Optional[str] = None
    color: Optional[str] = None
    style: Optional[str] = None
    gender: Optional[str] = None
    rating: Optional[float] = None
    stock_available: Optional[int] = None
    target_allocation: Optional[float] = None
    allocation_share_pct: float = Field(ge=0)
    affiliate_url: Optional[str] = None


class BudgetOutfitResult(BaseModel):
    outfit_id: str
    look_name: str
    total: float = Field(ge=0)
    budget: float = Field(gt=0)
    remaining_budget: float = Field(ge=0)
    utilization_pct: float = Field(ge=0, le=100)
    score: float
    explanation: str
    items: List[BudgetOutfitItem]


class BudgetBuildResponse(BaseModel):
    status: Literal["matched", "no_match"]
    message: str
    budget: float
    occasion: Optional[str] = None
    style: Optional[str] = None
    gender: Optional[str] = None
    preferred_colors: List[str] = Field(default_factory=list)
    required_categories: List[str] = Field(default_factory=list)
    outfits: List[BudgetOutfitResult] = Field(default_factory=list)
    total_candidates_considered: int = 0
    has_more_variants: bool = False
    allocation_targets: Dict[str, float] = Field(default_factory=dict)
