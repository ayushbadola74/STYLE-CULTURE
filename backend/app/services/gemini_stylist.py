"""Google GenAI (official `google-genai` SDK) styling recommendation service."""

from __future__ import annotations

import json
import logging
from typing import Any, Dict, Optional, Tuple

from pydantic import ValidationError

from app.core.config import get_settings
from app.schemas.style import GeminiOutfitSchema

logger = logging.getLogger(__name__)

ALLOWED_IMAGE_MIME_TYPES = {"image/jpeg", "image/png", "image/webp"}


class GeminiStylistError(Exception):
    """Base error for Gemini styling failures with safe client-facing metadata."""

    def __init__(self, message: str, status_code: int = 502, error_code: str = "AI_ERROR") -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.error_code = error_code


class GeminiNotConfiguredError(GeminiStylistError):
    def __init__(self) -> None:
        super().__init__(
            "AI Stylist is not configured on the server. Set GEMINI_API_KEY in the backend environment.",
            status_code=503,
            error_code="AI_NOT_CONFIGURED",
        )


class GeminiRateLimitError(GeminiStylistError):
    def __init__(self) -> None:
        super().__init__(
            "AI Stylist is temporarily rate limited. Please wait a moment and try again.",
            status_code=429,
            error_code="AI_RATE_LIMITED",
        )


class GeminiAuthError(GeminiStylistError):
    def __init__(self) -> None:
        super().__init__(
            "AI Stylist authentication failed on the server. Verify the backend Gemini API configuration.",
            status_code=502,
            error_code="AI_AUTH_ERROR",
        )


class GeminiTimeoutError(GeminiStylistError):
    def __init__(self) -> None:
        super().__init__(
            "AI Stylist timed out while generating recommendations. Please try again.",
            status_code=504,
            error_code="AI_TIMEOUT",
        )


class GeminiMalformedResponseError(GeminiStylistError):
    def __init__(self) -> None:
        super().__init__(
            "AI Stylist returned an unexpected response format. Please try again.",
            status_code=502,
            error_code="AI_MALFORMED_RESPONSE",
        )


class InvalidImageError(GeminiStylistError):
    def __init__(self, message: str) -> None:
        super().__init__(message, status_code=400, error_code="INVALID_IMAGE")


def validate_uploaded_image(
    image_bytes: bytes, content_type: Optional[str], max_bytes: int
) -> Tuple[bytes, str]:
    """Validate uploaded image size, declared MIME type, and file signature (magic bytes)."""
    if not image_bytes:
        raise InvalidImageError("Uploaded image file is empty.")
    if len(image_bytes) > max_bytes:
        max_mb = max_bytes / (1024 * 1024)
        raise InvalidImageError(f"Image exceeds the maximum allowed size of {max_mb:.1f} MB.")

    mime = (content_type or "").split(";", 1)[0].strip().lower()
    if mime == "image/jpg":
        mime = "image/jpeg"
    if mime not in ALLOWED_IMAGE_MIME_TYPES:
        raise InvalidImageError("Unsupported image format. Please upload a JPEG, PNG, or WebP image.")

    # Verify actual file signature matches an allowed raster format
    is_jpeg = image_bytes.startswith(b"\xff\xd8\xff")
    is_png = image_bytes.startswith(b"\x89PNG\r\n\x1a\n")
    is_webp = len(image_bytes) >= 12 and image_bytes[:4] == b"RIFF" and image_bytes[8:12] == b"WEBP"

    if (mime == "image/jpeg" and not is_jpeg) or (mime == "image/png" and not is_png) or (mime == "image/webp" and not is_webp):
        raise InvalidImageError("Uploaded file content does not match its declared image format.")

    return image_bytes, mime


def _build_prompt(
    preferences: Dict[str, Any],
    has_image: bool,
    catalog_context: Optional[list] = None,
) -> str:
    colors = preferences.get("preferred_colors")
    colors_str = ", ".join(colors) if isinstance(colors, list) and colors else "Not specified"

    catalog_block = ""
    if catalog_context:
        rows = [
            f"  - id={p['id']} | {p['category']} | {p['name']} by {p['brand']} | ₹{p['price']:.0f} | color={p.get('color') or 'N/A'} | style={p.get('style') or 'N/A'}"
            for p in catalog_context[:40]
        ]
        catalog_block = (
            "\nAvailable real catalog products (select ONLY from these exact integer IDs for recommended_product_ids; combined price MUST stay <= budget):\n"
            + "\n".join(rows)
            + "\n"
        )
        id_rule = "1. Select real product IDs ONLY from the list above for recommended_product_ids (do not invent IDs, SKUs, prices, or URLs). Keep their combined price <= maximum budget."
    else:
        id_rule = "1. No live catalog list is available. Set recommended_product_ids to [] and do NOT invent product IDs, SKUs, store links, or prices."

    lines = [
        "Act as STYLE CULTURE's senior fashion stylist.",
        "Create one cohesive, realistic, budget-conscious outfit recommendation for the profile below.",
        "",
        "User styling inputs:",
        f"- Maximum Budget (INR): ₹{float(preferences.get('budget', 5000)):,.0f}",
        f"- Preferred Style: {preferences.get('style') or 'Smart Casual'}",
        f"- Occasion: {preferences.get('occasion') or 'Casual'}",
        f"- Gender: {preferences.get('gender') or 'Not specified'}",
        f"- Height: {preferences.get('height')} cm" if preferences.get("height") else "- Height: Not specified",
        f"- Body Shape: {preferences.get('body_shape') or 'Not specified'}",
        f"- Skin Tone: {preferences.get('skin_tone') or 'Not specified'}",
        f"- Clothing Size: {preferences.get('size') or 'Not specified'}",
        f"- Preferred Colors: {colors_str}",
        f"- Additional Notes: {preferences.get('notes') or 'None'}",
        f"- Reference Photo Attached: {'Yes' if has_image else 'No'}",
        catalog_block,
        "Strict rules:",
        id_rule,
        "2. Keep estimated_budget strictly less than or equal to the user's maximum budget in INR.",
        "3. Recommend practical clothing categories (e.g., Top/Shirt, Bottom/Trousers, Footwear, Accessories).",
        (
            "4. A photo is attached: provide brief, respectful styling observations in image_analysis_notes based solely on visible cues (do not guess sensitive personal traits)."
            if has_image
            else "4. No photo is attached: set image_analysis_notes to null and do NOT claim to have analyzed a photo."
        ),
        "5. Return strictly valid JSON matching the requested schema.",
    ]
    return "\n".join(lines)


def _strip_json_fences(raw_text: str) -> str:
    text = raw_text.strip()
    if text.startswith("```"):
        text = text.removeprefix("```json").removeprefix("```").strip()
        if text.endswith("```"):
            text = text[:-3].strip()
    return text


def _classify_gemini_exception(exc: Exception) -> GeminiStylistError:
    status_code = getattr(exc, "code", None) or getattr(exc, "status_code", None)
    exc_name = exc.__class__.__name__.lower()
    err_text = str(exc).lower()

    if isinstance(exc, TimeoutError) or "timeout" in exc_name or "deadline" in err_text:
        return GeminiTimeoutError()
    if status_code == 429 or "resource_exhausted" in err_text or "rate limit" in err_text or "quota" in err_text:
        return GeminiRateLimitError()
    if (
        status_code in {401, 403}
        or "api_key_invalid" in err_text
        or "api key not valid" in err_text
        or "unauthenticated" in err_text
        or "permission_denied" in err_text
    ):
        return GeminiAuthError()
    if status_code == 404 or "not_found" in err_text or "no longer available" in err_text:
        return GeminiStylistError(
            "Configured Gemini model is unavailable or deprecated. Update GEMINI_MODEL on the server.",
            status_code=502,
            error_code="AI_MODEL_UNAVAILABLE",
        )
    if status_code == 400:
        return GeminiStylistError(
            "AI Stylist request was rejected by Gemini. Verify backend model and API configuration.",
            status_code=502,
            error_code="AI_BAD_REQUEST",
        )
    return GeminiStylistError(
        "AI Stylist service is currently unavailable. Please try again shortly.",
        status_code=502,
        error_code="AI_SERVICE_UNAVAILABLE",
    )


def generate_style_recommendation_with_gemini(
    preferences: Dict[str, Any],
    image_bytes: Optional[bytes] = None,
    image_mime_type: Optional[str] = None,
    catalog_context: Optional[list] = None,
) -> Tuple[GeminiOutfitSchema, str, bool]:
    """
    Generate a validated, structured outfit recommendation using the official `google-genai` SDK.
    Never returns fabricated fallback recommendations on missing key or service error.

    Returns: (parsed_outfit_schema, model_name, image_analyzed)
    """
    settings = get_settings()
    if not settings.is_gemini_configured:
        raise GeminiNotConfiguredError()

    has_image = image_bytes is not None
    if has_image:
        image_bytes, image_mime_type = validate_uploaded_image(
            image_bytes, image_mime_type, settings.gemini_max_image_bytes
        )

    from google import genai
    from google.genai import types

    model_name = settings.gemini_model
    timeout_ms = int(settings.gemini_timeout_seconds * 1000)

    prompt = _build_prompt(preferences, has_image=has_image, catalog_context=catalog_context)
    contents: Any
    if has_image and image_bytes and image_mime_type:
        contents = [
            types.Part.from_bytes(data=image_bytes, mime_type=image_mime_type),
            prompt,
        ]
    else:
        contents = prompt

    client = genai.Client(
        api_key=settings.gemini_api_key,
        http_options=types.HttpOptions(timeout=timeout_ms),
    )

    try:
        logger.info("Requesting Gemini recommendation (model=%s, image=%s)", model_name, has_image)
        response = client.models.generate_content(
            model=model_name,
            contents=contents,
            config=types.GenerateContentConfig(
                system_instruction=(
                    "You are STYLE CULTURE's editorial personal fashion stylist. "
                    "Respond only with structured JSON adhering to the schema."
                ),
                response_mime_type="application/json",
                response_schema=GeminiOutfitSchema,
                temperature=0.6,
            ),
        )
    except GeminiStylistError:
        raise
    except Exception as exc:
        status_code = getattr(exc, "code", None) or getattr(exc, "status_code", None)
        api_status = getattr(exc, "status", None)
        logger.warning(
            "Gemini request failed (model=%s, error_type=%s, http_status=%s, api_status=%s)",
            model_name,
            exc.__class__.__name__,
            status_code,
            api_status,
        )
        raise _classify_gemini_exception(exc) from exc

    parsed_obj = getattr(response, "parsed", None)
    try:
        if isinstance(parsed_obj, GeminiOutfitSchema):
            validated = parsed_obj
        elif isinstance(parsed_obj, dict):
            validated = GeminiOutfitSchema.model_validate(parsed_obj)
        else:
            raw_text = getattr(response, "text", None)
            if not raw_text or not isinstance(raw_text, str):
                raise GeminiMalformedResponseError()
            data = json.loads(_strip_json_fences(raw_text))
            validated = GeminiOutfitSchema.model_validate(data)
    except GeminiMalformedResponseError:
        raise
    except (json.JSONDecodeError, ValidationError, TypeError, ValueError) as exc:
        logger.warning("Gemini returned malformed response (error_type=%s)", exc.__class__.__name__)
        raise GeminiMalformedResponseError() from exc

    # Ensure we never claim image analysis occurred when no image was sent
    if not has_image:
        validated.image_analysis_notes = None

    # Clamp estimated budget honestly if the model exceeded the user's cap
    user_budget = float(preferences.get("budget", 0))
    if user_budget > 0 and validated.estimated_budget > user_budget:
        validated.estimated_budget = user_budget

    return validated, model_name, has_image


def analyze_user_style_and_photo(
    user_data: Dict[str, Any], photo_url: Optional[str] = None
) -> Dict[str, Any]:
    """
    Backwards-compatible wrapper invoking real Gemini generation.
    Raises GeminiStylistError instead of returning fabricated recommendations.
    """
    _ = photo_url  # Remote URL fetching is intentionally avoided for SSRF safety.
    recommendation, _, _ = generate_style_recommendation_with_gemini(user_data)
    return {
        "recommended_colors": recommendation.color_combination,
        "recommended_top_style": recommendation.recommended_top_style,
        "recommended_bottom_style": recommendation.recommended_bottom_style,
        "recommended_footwear_style": recommendation.recommended_footwear_style,
        "styling_advice": recommendation.styling_explanation,
    }
