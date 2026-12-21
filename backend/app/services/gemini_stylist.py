"""AI stylist service preserving existing Gemini integration and heuristic fallback."""

from __future__ import annotations

import json
import logging
from typing import Any, Dict, Optional

from app.core.config import get_settings

logger = logging.getLogger(__name__)


def analyze_user_style_and_photo(
    user_data: Dict[str, Any], photo_url: Optional[str] = None
) -> Dict[str, Any]:
    """
    Analyze user preferences & optional photo using Google Gemini API or heuristic fallback.
    """
    settings = get_settings()
    gemini_key = settings.gemini_api_key

    if gemini_key:
        try:
            import google.generativeai as genai

            genai.configure(api_key=gemini_key)
            model = genai.GenerativeModel("gemini-1.5-flash")
            prompt = f"""
            Act as STYLE CULTURE Senior AI Fashion Stylist.
            Analyze profile:
            - Gender: {user_data.get('gender')}
            - Height: {user_data.get('height')} cm
            - Body Shape: {user_data.get('body_shape')}
            - Skin Tone: {user_data.get('skin_tone')}
            - Preferred Style: {user_data.get('style')}
            - Occasion: {user_data.get('occasion')}
            - Budget: ₹{user_data.get('budget')}

            Return a valid JSON object with:
            - recommended_colors: list of strings
            - recommended_top_style: string
            - recommended_bottom_style: string
            - recommended_footwear_style: string
            - styling_advice: string
            """
            response = model.generate_content(prompt)
            raw_text = (response.text or "").strip()
            if raw_text.startswith("```"):
                raw_text = raw_text.removeprefix("```json").removeprefix("```").removesuffix("```").strip()
            parsed = json.loads(raw_text)
            return parsed
        except Exception as exc:
            logger.warning("Gemini API fallback triggered: %s", exc)

    # Heuristic fallback engine
    body_shape = str(user_data.get("body_shape") or "Athletic")
    skin_tone = str(user_data.get("skin_tone") or "Wheatish")
    style = str(user_data.get("style") or "Smart Casual")
    occasion = str(user_data.get("occasion") or "Dinner")

    colors = (
        ["Black", "Off-White", "Charcoal"]
        if skin_tone in ["Wheatish", "Medium", "Fair"]
        else ["Beige", "Ivory", "Olive"]
    )

    return {
        "recommended_colors": colors,
        "recommended_top_style": "Oversized Shirt" if style == "Smart Casual" else "Structured Tee",
        "recommended_bottom_style": (
            "Straight Fit Jeans" if style == "Casual" else "Tailored Pleated Trousers"
        ),
        "recommended_footwear_style": (
            "Minimal White Sneakers"
            if occasion in ["Dinner", "Casual", "College"]
            else "Penny Loafers"
        ),
        "styling_advice": (
            f"For an {body_shape.lower()} build with {skin_tone.lower()} tone, "
            f"structured monochrome contrast elevates your silhouette seamlessly for {occasion.lower()}."
        ),
    }
