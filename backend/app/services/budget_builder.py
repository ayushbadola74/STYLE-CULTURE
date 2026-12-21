"""Deterministic balanced Budget Outfit Builder backed strictly by real PostgreSQL products."""

from __future__ import annotations

import itertools
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Sequence, Tuple

from app.schemas.budget import BudgetBuildRequest, BudgetBuildResponse, BudgetOutfitItem, BudgetOutfitResult

# Default complementary wardrobe slots & balanced target shares (sum = 1.00)
_SLOT_CATEGORY_MAP: Dict[str, set[str]] = {
    "top": {
        "shirts",
        "t-shirts",
        "tshirts",
        "tops",
        "polo shirts",
        "sweaters",
        "hoodies",
        "blouses",
        "kurtas",
    },
    "bottom": {
        "jeans",
        "trousers",
        "chinos",
        "pants",
        "skirts",
        "shorts",
    },
    "footwear": {
        "sneakers",
        "formal shoes",
        "shoes",
        "loafers",
        "boots",
        "heels",
        "sandals",
    },
    "accessory": {
        "watches",
        "belts",
        "accessories",
        "bags",
        "jackets",
        "sunglasses",
        "jewellery",
        "jewelry",
    },
}

_CORE_SLOTS: Tuple[Tuple[str, float], ...] = (
    ("top", 0.24),
    ("bottom", 0.28),
    ("footwear", 0.34),
)
_OPTIONAL_SLOT: Tuple[str, float] = ("accessory", 0.14)
_MAX_CANDIDATES_PER_SLOT = 12
_MAX_OUTFITS_RETURNED = 4


@dataclass(frozen=True)
class CandidateProduct:
    id: int
    product_id: str
    sku: str
    name: str
    brand: str
    category: str
    category_slug: Optional[str]
    price: float
    currency: str
    image: Optional[str]
    color: Optional[str]
    style: Optional[str]
    gender: Optional[str]
    occasions: Tuple[str, ...]
    rating: Optional[float]
    stock_available: Optional[int]
    affiliate_url: Optional[str]


def _normalize_token(value: Optional[str]) -> str:
    return (value or "").strip().lower().replace("_", " ")


def _matches_category(product: CandidateProduct, target: str) -> bool:
    norm = _normalize_token(target)
    if not norm:
        return False
    return _normalize_token(product.category) == norm or _normalize_token(product.category_slug) == norm


def _matches_slot(product: CandidateProduct, slot_name: str) -> bool:
    allowed = _SLOT_CATEGORY_MAP[slot_name]
    cat_norm = _normalize_token(product.category)
    slug_norm = _normalize_token(product.category_slug).replace("-", " ")
    return cat_norm in allowed or slug_norm in allowed


def _item_preference_score(
    product: CandidateProduct,
    style: Optional[str],
    occasion: Optional[str],
    preferred_colors: Sequence[str],
) -> float:
    score = 0.0
    if style:
        s_norm = _normalize_token(style)
        p_style = _normalize_token(product.style)
        if p_style == s_norm:
            score += 15.0
        elif p_style and (s_norm in p_style or p_style in s_norm):
            score += 8.0

    if occasion:
        o_norm = _normalize_token(occasion)
        if any(_normalize_token(occ) == o_norm for occ in product.occasions):
            score += 10.0

    if preferred_colors and product.color:
        p_color = _normalize_token(product.color)
        if any(_normalize_token(c) in p_color or p_color in _normalize_token(c) for c in preferred_colors):
            score += 10.0

    if product.rating is not None:
        score += (max(0.0, min(5.0, product.rating)) / 5.0) * 5.0

    return score


def _rank_slot_candidates(
    candidates: List[CandidateProduct],
    target_price: float,
    budget: float,
    style: Optional[str],
    occasion: Optional[str],
    preferred_colors: Sequence[str],
) -> List[CandidateProduct]:
    affordable = [p for p in candidates if p.price <= budget]
    if not affordable:
        return []

    def sort_key(product: CandidateProduct) -> Tuple[float, float, int]:
        pref = _item_preference_score(product, style, occasion, preferred_colors)
        balance = max(0.0, 1.0 - abs(product.price - target_price) / max(budget, 1.0)) * 20.0
        return (-(pref + balance), product.price, product.id)

    return sorted(affordable, key=sort_key)[:_MAX_CANDIDATES_PER_SLOT]


def _score_combo(
    combo: Sequence[Tuple[str, CandidateProduct, float]],
    budget: float,
    style: Optional[str],
    occasion: Optional[str],
    preferred_colors: Sequence[str],
) -> Tuple[float, float]:
    total = sum(item.price for _, item, _ in combo)
    count = len(combo)
    if count == 0 or total > budget:
        return (-1.0, 0.0)

    # 1. Balance score (up to 40 pts): rewards prices close to each slot's target share
    balance_terms = [
        max(0.0, 1.0 - abs(item.price - target) / max(target, 1.0))
        for _, item, target in combo
    ]
    balance_score = (sum(balance_terms) / count) * 40.0

    # 2. Preference score (up to 35 pts): style, occasion, color alignment
    pref_sum = sum(
        _item_preference_score(item, style, occasion, preferred_colors) for _, item, _ in combo
    )
    # _item_preference_score max is 40 (15+10+10+5); scale cleanly to 35
    pref_score = min(35.0, (pref_sum / (count * 35.0)) * 35.0)

    # 3. Budget utilization (up to 15 pts): prefer sensible usage without overspending
    utilization = total / budget
    utilization_score = min(1.0, utilization) * 15.0

    # 4. Completeness bonus (up to 10 pts) for adding complementary pieces
    completeness_score = min(10.0, (count / 4.0) * 10.0)

    total_score = round(balance_score + pref_score + utilization_score + completeness_score, 2)
    return (total_score, utilization)


def _build_explanation(
    combo: Sequence[Tuple[str, CandidateProduct, float]],
    budget: float,
    total: float,
    remaining: float,
    style: Optional[str],
    occasion: Optional[str],
    preferred_colors: Sequence[str],
) -> str:
    categories = [item.category for _, item, _ in combo]
    util_pct = (total / budget) * 100.0
    parts = [
        f"Balanced {len(combo)}-piece outfit ({', '.join(categories)}) using {util_pct:.0f}% of your ₹{budget:,.0f} budget with ₹{remaining:,.0f} remaining."
    ]
    if style:
        style_matches = sum(
            1 for _, item, _ in combo if _normalize_token(item.style) == _normalize_token(style)
        )
        if style_matches:
            parts.append(f"{style_matches}/{len(combo)} items match your {style} style preference.")
    if occasion:
        occ_matches = sum(
            1
            for _, item, _ in combo
            if any(_normalize_token(o) == _normalize_token(occasion) for o in item.occasions)
        )
        if occ_matches:
            parts.append(f"{occ_matches}/{len(combo)} items are suited for {occasion}.")
    if preferred_colors:
        color_matches = sum(
            1
            for _, item, _ in combo
            if item.color
            and any(_normalize_token(c) in _normalize_token(item.color) for c in preferred_colors)
        )
        if color_matches:
            parts.append(f"{color_matches}/{len(combo)} items align with your preferred colors.")
    untracked = sum(1 for _, item, _ in combo if item.stock_available is None)
    if untracked:
        parts.append("Note: inventory count is not tracked for one or more selected items.")
    return " ".join(parts)


def _make_look_name(
    combo: Sequence[Tuple[str, CandidateProduct, float]],
    style: Optional[str],
    occasion: Optional[str],
) -> str:
    if style and occasion:
        return f"{style.title()} {occasion.title()} Edit"
    if style:
        return f"{style.title()} Complete Look"
    if occasion:
        return f"{occasion.title()} Curated Edit"
    first_style = next((item.style for _, item, _ in combo if item.style), None)
    return f"{first_style} Edit" if first_style else "Balanced Budget Look"


def _select_diverse_outfits(
    ranked: List[Tuple[float, float, Tuple[Tuple[str, CandidateProduct, float], ...]]],
    variant_offset: int,
    limit: int = _MAX_OUTFITS_RETURNED,
) -> Tuple[List[Tuple[float, float, Tuple[Tuple[str, CandidateProduct, float], ...]]], bool]:
    # Deduplicate exact same product-ID sets while preserving rank order
    unique_combos: List[Tuple[float, float, Tuple[Tuple[str, CandidateProduct, float], ...]]] = []
    seen_sets = set()
    for entry in ranked:
        ids = frozenset(item.id for _, item, _ in entry[2])
        if ids not in seen_sets:
            seen_sets.add(ids)
            unique_combos.append(entry)

    # Order for diversity: prefer outfits differing from previous picks
    selected: List[Tuple[float, float, Tuple[Tuple[str, CandidateProduct, float], ...]]] = []
    if not unique_combos:
        return [], False

    sliced = unique_combos[variant_offset:]
    if not sliced:
        return [], False

    for entry in sliced:
        if len(selected) >= limit:
            break
        selected.append(entry)

    has_more = (variant_offset + len(selected)) < len(unique_combos)
    return selected, has_more


def build_budget_outfits(
    candidates: List[CandidateProduct],
    req: BudgetBuildRequest,
) -> BudgetBuildResponse:
    """Deterministically build balanced outfits strictly from eligible database products."""
    budget = float(req.budget)
    pref_colors = req.preferred_colors or []
    req_cats = req.required_categories or []

    # Exclude out-of-stock products when inventory rows exist
    eligible = [p for p in candidates if p.stock_available is None or p.stock_available > 0]

    base_resp: Dict[str, Any] = {
        "budget": budget,
        "occasion": req.occasion,
        "style": req.style,
        "gender": req.gender,
        "preferred_colors": pref_colors,
        "required_categories": req_cats,
        "total_candidates_considered": len(eligible),
    }

    if not eligible:
        return BudgetBuildResponse(
            status="no_match",
            message="No eligible in-stock products were found in the catalog for your filters.",
            outfits=[],
            has_more_variants=False,
            allocation_targets={},
            **base_resp,
        )

    ranked_combos: List[
        Tuple[float, float, Tuple[Tuple[str, CandidateProduct, float], ...]]
    ] = []
    allocation_targets: Dict[str, float] = {}

    if req_cats:
        share = round(budget / len(req_cats), 2)
        slot_pools: List[Tuple[str, float, List[CandidateProduct]]] = []
        missing_categories: List[str] = []

        for cat_name in req_cats:
            slot_key = _normalize_token(cat_name)
            allocation_targets[cat_name] = share
            matching = [p for p in eligible if _matches_category(p, cat_name)]
            if not matching:
                missing_categories.append(cat_name)
                continue
            ranked_pool = _rank_slot_candidates(
                matching, share, budget, req.style, req.occasion, pref_colors
            )
            if not ranked_pool:
                missing_categories.append(f"{cat_name} (none under ₹{budget:,.0f})")
                continue
            slot_pools.append((slot_key, share, ranked_pool))

        if missing_categories:
            return BudgetBuildResponse(
                status="no_match",
                message=(
                    "Unable to build an outfit because no eligible products were found for: "
                    + ", ".join(missing_categories)
                    + "."
                ),
                outfits=[],
                has_more_variants=False,
                allocation_targets=allocation_targets,
                **base_resp,
            )

        for combo in itertools.product(*(pool for _, _, pool in slot_pools)):
            # Strictly prevent duplicate product IDs within a single outfit
            if len({p.id for p in combo}) != len(combo):
                continue
            total = sum(p.price for p in combo)
            if total > budget:
                continue
            tagged = tuple(
                (slot_pools[idx][0], combo[idx], slot_pools[idx][1]) for idx in range(len(combo))
            )
            score, util = _score_combo(tagged, budget, req.style, req.occasion, pref_colors)
            ranked_combos.append((score, util, tagged))
    else:
        slot_pools_map: Dict[str, List[CandidateProduct]] = {}
        for slot_name, weight in _CORE_SLOTS:
            target = round(budget * weight, 2)
            allocation_targets[slot_name] = target
            raw = [p for p in eligible if _matches_slot(p, slot_name)]
            slot_pools_map[slot_name] = _rank_slot_candidates(
                raw, target, budget, req.style, req.occasion, pref_colors
            )

        opt_name, opt_weight = _OPTIONAL_SLOT
        opt_target = round(budget * opt_weight, 2)
        allocation_targets[opt_name] = opt_target
        opt_raw = [p for p in eligible if _matches_slot(p, opt_name)]
        opt_pool = _rank_slot_candidates(
            opt_raw, opt_target, budget, req.style, req.occasion, pref_colors
        )

        # Require core complementary slots (top, bottom, footwear) to build a complete outfit
        missing_core = [name for name, _ in _CORE_SLOTS if not slot_pools_map[name]]
        if missing_core:
            return BudgetBuildResponse(
                status="no_match",
                message=(
                    "Not enough matching catalog categories to build a complete outfit "
                    f"(missing: {', '.join(missing_core)}). Try clearing filters or specifying required categories."
                ),
                outfits=[],
                has_more_variants=False,
                allocation_targets=allocation_targets,
                **base_resp,
            )

        top_target = allocation_targets["top"]
        bottom_target = allocation_targets["bottom"]
        foot_target = allocation_targets["footwear"]

        for top in slot_pools_map["top"]:
            for bottom in slot_pools_map["bottom"]:
                if bottom.id == top.id:
                    continue
                for shoe in slot_pools_map["footwear"]:
                    if shoe.id in {top.id, bottom.id}:
                        continue
                    core_total = top.price + bottom.price + shoe.price
                    if core_total > budget:
                        continue

                    core_tagged = (
                        ("top", top, top_target),
                        ("bottom", bottom, bottom_target),
                        ("footwear", shoe, foot_target),
                    )
                    rem = budget - core_total
                    best_acc: Optional[CandidateProduct] = None
                    valid_accs = [
                        a for a in opt_pool if a.id not in {top.id, bottom.id, shoe.id} and a.price <= rem
                    ]
                    if valid_accs:
                        # Pick the most balanced accessory (closest to target share + preference score)
                        best_acc = max(
                            valid_accs,
                            key=lambda a: (
                                _item_preference_score(a, req.style, req.occasion, pref_colors)
                                + max(0.0, 1.0 - abs(a.price - opt_target) / max(opt_target, 1.0)) * 20.0
                            ),
                        )

                    if best_acc is not None:
                        full_tagged = (*core_tagged, ("accessory", best_acc, opt_target))
                        s_full, u_full = _score_combo(
                            full_tagged, budget, req.style, req.occasion, pref_colors
                        )
                        ranked_combos.append((s_full, u_full, full_tagged))
                    else:
                        s_core, u_core = _score_combo(
                            core_tagged, budget, req.style, req.occasion, pref_colors
                        )
                        ranked_combos.append((s_core, u_core, core_tagged))

    if not ranked_combos:
        return BudgetBuildResponse(
            status="no_match",
            message=(
                f"No complete outfit combination fits within ₹{budget:,.0f}. "
                "Try increasing your budget or relaxing filters."
            ),
            outfits=[],
            has_more_variants=False,
            allocation_targets=allocation_targets,
            **base_resp,
        )

    ranked_combos.sort(
        key=lambda entry: (-entry[0], -entry[1], tuple(item.id for _, item, _ in entry[2]))
    )
    selected, has_more = _select_diverse_outfits(ranked_combos, req.variant_offset)

    if not selected:
        return BudgetBuildResponse(
            status="no_match",
            message="No additional outfit combinations are available for this budget.",
            outfits=[],
            has_more_variants=False,
            allocation_targets=allocation_targets,
            **base_resp,
        )

    outfits: List[BudgetOutfitResult] = []
    for idx, (score, util, tagged_items) in enumerate(selected, start=1):
        total = round(sum(item.price for _, item, _ in tagged_items), 2)
        remaining = round(budget - total, 2)
        id_sig = "-".join(str(item.id) for _, item, _ in tagged_items)
        items_out = [
            BudgetOutfitItem(
                id=item.id,
                product_id=item.product_id,
                sku=item.sku,
                name=item.name,
                brand=item.brand,
                category=item.category,
                category_slug=item.category_slug,
                slot=slot,
                price=item.price,
                currency=item.currency,
                image=item.image,
                color=item.color,
                style=item.style,
                gender=item.gender,
                rating=item.rating,
                stock_available=item.stock_available,
                target_allocation=target,
                allocation_share_pct=round((item.price / budget) * 100.0, 1),
                affiliate_url=item.affiliate_url,
            )
            for slot, item, target in tagged_items
        ]
        outfits.append(
            BudgetOutfitResult(
                outfit_id=f"budget_{req.variant_offset + idx}_{id_sig}",
                look_name=_make_look_name(tagged_items, req.style, req.occasion),
                total=total,
                budget=budget,
                remaining_budget=remaining,
                utilization_pct=round(util * 100.0, 1),
                score=score,
                explanation=_build_explanation(
                    tagged_items, budget, total, remaining, req.style, req.occasion, pref_colors
                ),
                items=items_out,
            )
        )

    return BudgetBuildResponse(
        status="matched",
        message=f"Found {len(outfits)} balanced outfit option(s) within ₹{budget:,.0f}.",
        outfits=outfits,
        has_more_variants=has_more,
        allocation_targets=allocation_targets,
        **base_resp,
    )
