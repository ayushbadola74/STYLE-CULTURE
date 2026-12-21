"""Replaceable AI Virtual Try-On provider abstraction.

Architecture rationale:
- STYLE CULTURE's existing Gemini text/vision model (`gemini-3.5-flash-lite`) generates structured
  styling recommendations and CANNOT perform faithful garment-transfer virtual try-on.
- Dedicated Virtual Try-On providers preserve the person's face, hair, skin, pose, body proportions,
  and background while draping the selected garment realistically.
- Supported adapters:
  1. `huggingface` (default free hosted priority): Hugging Face ZeroGPU Gradio Space running
     `fashn-ai/fashn-vton-1.5` (Apache-2.0 license, commercially permissive) via Gradio 5 REST API.
  2. `fal_fashn` (optional paid): FASHN Virtual Try-On v1.6 via fal.ai (`FAL_KEY`).
  3. `fashn_direct` (optional paid): FASHN official REST API (`FASHN_API_KEY`).
- Additional providers (e.g., Google Vertex AI virtual-try-on-001) can be
  plugged in by subclassing `VirtualTryOnProvider` without modifying API routes or React UI.
"""

from __future__ import annotations

import json
import logging
import re
import time
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Any, Dict, Optional, Tuple

import httpx

from app.core.config import get_settings
from app.services.tryon_storage import (
    TryOnImageError,
    download_image_bytes_safely,
    to_data_url,
)

logger = logging.getLogger(__name__)


class TryOnProviderError(Exception):
    def __init__(self, message: str, status_code: int = 502, error_code: str = "TRYON_ERROR") -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.error_code = error_code


@dataclass
class TryOnGenerationInput:
    person_image_bytes: bytes
    person_mime_type: str
    garment_image_url: Optional[str]
    garment_image_bytes: Optional[bytes]
    garment_mime_type: Optional[str]
    garment_category: str = "auto"  # 'auto' | 'tops' | 'bottoms' | 'one-pieces'
    mode: str = "balanced"  # 'performance' | 'balanced' | 'quality'


@dataclass
class TryOnGenerationOutput:
    image_bytes: bytes
    mime_type: str
    provider: str
    model_used: str


# Map STYLE CULTURE product category strings to Virtual Try-On garment categories
_TOPS_KEYWORDS = (
    "shirt", "t-shirt", "tshirt", "tee", "top", "blouse", "jacket", "coat",
    "hoodie", "sweatshirt", "sweater", "pullover", "cardigan", "blazer",
    "kurta", "sherwani", "tunic", "knitwear", "winter", "outerwear", "polo",
    "vest", "shrug", "bomber", "denim jacket",
)
_BOTTOMS_KEYWORDS = (
    "jean", "trouser", "pant", "short", "skirt", "jogger", "chino",
    "legging", "cargo", "slack", "bottom", "palazzo", "dhoti",
)
_ONE_PIECE_KEYWORDS = (
    "dress", "saree", "sari", "jumpsuit", "gown", "suit", "lehenga",
    "co-ord", "coord", "romper", "kaftan", "anarkali", "one-piece",
)
_UNSUPPORTED_KEYWORDS = (
    "watch", "jewel", "necklace", "earring", "bracelet", "ring", "bag",
    "backpack", "wallet", "belt", "sunglass", "eyewear", "perfume", "beauty",
    "cosmetic", "cap", "hat", "scarf", "sock", "shoe", "sneaker", "boot",
    "loafer", "heel", "sandal", "footwear", "accessor",
)


def _matches_any(text: str, keywords: Tuple[str, ...]) -> bool:
    for kw in keywords:
        if re.search(rf"\b{re.escape(kw)}(?:e?s)?\b", text):
            return True
    return False


def classify_product_for_tryon(
    category_name: Optional[str], product_name: Optional[str] = None
) -> Tuple[str, bool]:
    """Return `(garment_category, is_supported_for_tryon)` using word-boundary matching."""
    haystack = f"{category_name or ''} {product_name or ''}".lower()

    if _matches_any(haystack, _UNSUPPORTED_KEYWORDS) and not _matches_any(
        haystack, ("shirt", "dress", "jacket", "trouser", "jean", "kurta", "saree", "hoodie", "blazer", "sweater", "coat", "top")
    ):
        return "auto", False
    if _matches_any(haystack, _ONE_PIECE_KEYWORDS):
        return "one-pieces", True
    if _matches_any(haystack, _BOTTOMS_KEYWORDS):
        return "bottoms", True
    if _matches_any(haystack, _TOPS_KEYWORDS):
        return "tops", True
    if _matches_any(haystack, _UNSUPPORTED_KEYWORDS):
        return "auto", False
    return "auto", True


class VirtualTryOnProvider(ABC):
    name: str
    label: str
    model_name: str

    @property
    @abstractmethod
    def is_configured(self) -> bool:
        ...

    @abstractmethod
    def generate_tryon(self, request: TryOnGenerationInput) -> TryOnGenerationOutput:
        ...


class FalFashnProvider(VirtualTryOnProvider):
    """FASHN Virtual Try-On v1.6 hosted on fal.ai (`fal-ai/fashn/tryon/v1.6`)."""

    name = "fal_fashn"
    label = "FASHN Virtual Try-On v1.6 (via fal.ai)"

    def __init__(self) -> None:
        settings = get_settings()
        self._api_key = settings.fal_api_key
        self.model_name = settings.fal_tryon_model or "fal-ai/fashn/tryon/v1.6"
        self._timeout = float(settings.tryon_timeout_seconds)

    @property
    def is_configured(self) -> bool:
        return bool(self._api_key)

    def generate_tryon(self, request: TryOnGenerationInput) -> TryOnGenerationOutput:
        if not self._api_key:
            raise TryOnProviderError(
                "Virtual Try-On is not configured. Set FAL_KEY in the backend environment.",
                status_code=503,
                error_code="TRYON_NOT_CONFIGURED",
            )

        person_data_uri = to_data_url(request.person_image_bytes, request.person_mime_type)
        if request.garment_image_bytes and request.garment_mime_type:
            garment_ref = to_data_url(request.garment_image_bytes, request.garment_mime_type)
        elif request.garment_image_url:
            garment_ref = request.garment_image_url
        else:
            raise TryOnProviderError(
                "Selected product does not have a usable garment image.",
                status_code=400,
                error_code="MISSING_GARMENT_IMAGE",
            )

        mode = request.mode if request.mode in {"performance", "balanced", "quality"} else "balanced"
        category = (
            request.garment_category
            if request.garment_category in {"auto", "tops", "bottoms", "one-pieces"}
            else "auto"
        )

        payload: Dict[str, Any] = {
            "model_image": person_data_uri,
            "garment_image": garment_ref,
            "category": category,
            "garment_photo_type": "auto",
            "mode": mode,
            "num_samples": 1,
            "output_format": "png",
        }

        endpoint = f"https://fal.run/{self.model_name}"
        headers = {
            "Authorization": f"Key {self._api_key}",
            "Content-Type": "application/json",
        }

        try:
            with httpx.Client(timeout=self._timeout) as client:
                res = client.post(endpoint, headers=headers, json=payload)
        except httpx.TimeoutException as exc:
            logger.warning("fal.ai virtual try-on timed out (model=%s)", self.model_name)
            raise TryOnProviderError(
                "Virtual Try-On generation timed out. Please try again with a clearer photo.",
                status_code=504,
                error_code="TRYON_TIMEOUT",
            ) from exc
        except httpx.HTTPError as exc:
            logger.warning("fal.ai HTTP error (%s)", exc.__class__.__name__)
            raise TryOnProviderError(
                "Unable to reach the Virtual Try-On AI service. Please try again shortly.",
                status_code=502,
                error_code="TRYON_UNAVAILABLE",
            ) from exc

        if res.status_code == 429:
            raise TryOnProviderError(
                "Virtual Try-On service is temporarily rate limited. Please wait a moment and retry.",
                status_code=429,
                error_code="TRYON_RATE_LIMITED",
            )
        if res.status_code in {401, 403}:
            logger.warning("fal.ai authentication rejected (status=%s)", res.status_code)
            raise TryOnProviderError(
                "Virtual Try-On provider authentication failed. Verify FAL_KEY on the server.",
                status_code=502,
                error_code="TRYON_AUTH_ERROR",
            )
        if res.status_code >= 400:
            logger.warning("fal.ai rejected try-on request (status=%s)", res.status_code)
            raise TryOnProviderError(
                "The AI provider could not generate a try-on image for this photo and outfit combination.",
                status_code=502,
                error_code="TRYON_GENERATION_FAILED",
            )

        data = res.json()
        images = data.get("images") or []
        if not images or not isinstance(images, list) or not images[0].get("url"):
            raise TryOnProviderError(
                "The AI provider returned an unexpected response with no generated image.",
                status_code=502,
                error_code="TRYON_MALFORMED_RESPONSE",
            )

        out_url = str(images[0]["url"])
        try:
            img_bytes, out_mime = download_image_bytes_safely(out_url, timeout_seconds=30.0)
        except TryOnImageError as exc:
            raise TryOnProviderError(
                "Failed to retrieve the generated try-on image securely.",
                status_code=exc.status_code,
                error_code="TRYON_RESULT_FETCH_FAILED",
            ) from exc

        return TryOnGenerationOutput(
            image_bytes=img_bytes,
            mime_type=out_mime,
            provider=self.name,
            model_used=self.model_name,
        )


class FashnDirectProvider(VirtualTryOnProvider):
    """Official FASHN Virtual Try-On REST API (`https://api.fashn.ai/v1/run`)."""

    name = "fashn_direct"
    label = "FASHN Virtual Try-On Direct API"
    model_name = "tryon-v1.6"

    def __init__(self) -> None:
        settings = get_settings()
        self._api_key = settings.fashn_api_key
        self._timeout = float(settings.tryon_timeout_seconds)

    @property
    def is_configured(self) -> bool:
        return bool(self._api_key)

    def generate_tryon(self, request: TryOnGenerationInput) -> TryOnGenerationOutput:
        if not self._api_key:
            raise TryOnProviderError(
                "Virtual Try-On is not configured. Set FASHN_API_KEY in the backend environment.",
                status_code=503,
                error_code="TRYON_NOT_CONFIGURED",
            )

        person_data_uri = to_data_url(request.person_image_bytes, request.person_mime_type)
        garment_ref = (
            to_data_url(request.garment_image_bytes, request.garment_mime_type)
            if request.garment_image_bytes and request.garment_mime_type
            else request.garment_image_url
        )
        if not garment_ref:
            raise TryOnProviderError(
                "Selected product does not have a usable garment image.",
                status_code=400,
                error_code="MISSING_GARMENT_IMAGE",
            )

        headers = {
            "Authorization": f"Bearer {self._api_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "model_name": self.model_name,
            "inputs": {
                "model_image": person_data_uri,
                "garment_image": garment_ref,
                "category": request.garment_category,
                "mode": request.mode if request.mode in {"performance", "balanced", "quality"} else "balanced",
            },
        }

        deadline = time.monotonic() + self._timeout
        try:
            with httpx.Client(timeout=25.0) as client:
                start = client.post("https://api.fashn.ai/v1/run", headers=headers, json=payload)
                if start.status_code == 429:
                    raise TryOnProviderError(
                        "Virtual Try-On service is temporarily rate limited.",
                        status_code=429,
                        error_code="TRYON_RATE_LIMITED",
                    )
                if start.status_code in {401, 403}:
                    raise TryOnProviderError(
                        "Virtual Try-On provider authentication failed. Verify FASHN_API_KEY.",
                        status_code=502,
                        error_code="TRYON_AUTH_ERROR",
                    )
                if start.status_code >= 400:
                    raise TryOnProviderError(
                        "The AI provider rejected this Virtual Try-On request.",
                        status_code=502,
                        error_code="TRYON_GENERATION_FAILED",
                    )
                pred_id = start.json().get("id")
                if not pred_id:
                    raise TryOnProviderError(
                        "Unexpected response from FASHN API (missing job ID).",
                        status_code=502,
                        error_code="TRYON_MALFORMED_RESPONSE",
                    )

                while time.monotonic() < deadline:
                    poll = client.get(f"https://api.fashn.ai/v1/status/{pred_id}", headers=headers)
                    if poll.status_code >= 400:
                        raise TryOnProviderError(
                            "Failed while checking Virtual Try-On job status.",
                            status_code=502,
                            error_code="TRYON_STATUS_ERROR",
                        )
                    pdata = poll.json()
                    pstatus = str(pdata.get("status") or "").lower()
                    if pstatus == "completed":
                        outputs = pdata.get("output") or []
                        if not outputs:
                            raise TryOnProviderError(
                                "FASHN job completed without an output image.",
                                status_code=502,
                                error_code="TRYON_MALFORMED_RESPONSE",
                            )
                        img_bytes, out_mime = download_image_bytes_safely(
                            str(outputs[0]), timeout_seconds=30.0
                        )
                        return TryOnGenerationOutput(
                            image_bytes=img_bytes,
                            mime_type=out_mime,
                            provider=self.name,
                            model_used=self.model_name,
                        )
                    if pstatus == "failed":
                        raise TryOnProviderError(
                            "Virtual Try-On generation failed for this image combination.",
                            status_code=502,
                            error_code="TRYON_GENERATION_FAILED",
                        )
                    time.sleep(2.0)
        except TryOnProviderError:
            raise
        except httpx.TimeoutException as exc:
            raise TryOnProviderError(
                "Virtual Try-On generation timed out. Please try again.",
                status_code=504,
                error_code="TRYON_TIMEOUT",
            ) from exc
        except httpx.HTTPError as exc:
            raise TryOnProviderError(
                "Unable to reach FASHN Virtual Try-On service.",
                status_code=502,
                error_code="TRYON_UNAVAILABLE",
            ) from exc

        raise TryOnProviderError(
            "Virtual Try-On generation timed out while waiting for the AI provider.",
            status_code=504,
            error_code="TRYON_TIMEOUT",
        )


class HuggingFaceSpaceProvider(VirtualTryOnProvider):
    """FREE hosted Hugging Face ZeroGPU Space running FASHN VTON v1.5 (Apache-2.0).

    Uses Gradio 5's official REST API (`/gradio_api/upload` -> `/gradio_api/call/{api_name}`
    -> SSE stream `/gradio_api/call/{api_name}/{event_id}`) via pure `httpx` so Vercel
    serverless bundles stay lightweight without needing `gradio_client`.
    """

    name = "huggingface"
    label = "Hugging Face ZeroGPU — FASHN VTON v1.5 (Apache-2.0)"

    def __init__(self) -> None:
        settings = get_settings()
        self._space_url = settings.hf_resolved_space_url
        self._space_id = settings.hf_space_id or self._space_url or "huggingface-space"
        self._token = settings.hf_token
        self._api_name = (settings.hf_tryon_api_name or "tryon").strip().lstrip("/")
        self._timeout = float(settings.hf_tryon_timeout_seconds)
        self.model_name = f"fashn-ai/fashn-vton-1.5 ({self._space_id})"

    @property
    def is_configured(self) -> bool:
        return bool(self._space_url)

    def _headers(self) -> Dict[str, str]:
        headers: Dict[str, str] = {}
        if self._token:
            headers["Authorization"] = f"Bearer {self._token}"
        return headers

    def _classify_error_text(self, text: str, status_code: Optional[int] = None) -> TryOnProviderError:
        low = (text or "").lower()
        if (
            status_code == 429
            or "gpu quota" in low
            or "zerogpu quota" in low
            or "exceeded your" in low and "quota" in low
            or "daily quota" in low
        ):
            return TryOnProviderError(
                "Free daily Hugging Face ZeroGPU quota is currently exhausted. ZeroGPU resets 24 hours after first daily usage.",
                status_code=429,
                error_code="TRYON_QUOTA_EXHAUSTED",
            )
        if status_code in {401, 403} or "unauthorized" in low or "invalid token" in low:
            return TryOnProviderError(
                "Hugging Face Space authentication failed. Verify HF_TOKEN on the server.",
                status_code=502,
                error_code="TRYON_AUTH_ERROR",
            )
        if (
            status_code in {404, 502, 503}
            or "space is paused" in low
            or "sleeping" in low
            or "building" in low
            or "unavailable" in low
            or "runtime error" in low
        ):
            return TryOnProviderError(
                "The hosted Hugging Face ZeroGPU Space is currently unavailable, building, or sleeping. Please retry in a moment.",
                status_code=503,
                error_code="TRYON_SPACE_UNAVAILABLE",
            )
        if "timeout" in low or "timed out" in low or "queue is full" in low:
            return TryOnProviderError(
                "The hosted GPU queue timed out or is currently busy. Please retry shortly.",
                status_code=504,
                error_code="TRYON_TIMEOUT",
            )
        return TryOnProviderError(
            "Virtual Try-On generation failed on the hosted Hugging Face Space. Try a clearer front-facing photo.",
            status_code=502,
            error_code="TRYON_GENERATION_FAILED",
        )

    def _upload_file(
        self, client: httpx.Client, image_bytes: bytes, mime_type: str, filename: str
    ) -> str:
        res = client.post(
            f"{self._space_url}/gradio_api/upload",
            headers=self._headers(),
            files={"files": (filename, image_bytes, mime_type)},
        )
        if res.status_code >= 400:
            raise self._classify_error_text(res.text[:400], res.status_code)
        uploaded = res.json()
        if not isinstance(uploaded, list) or not uploaded or not isinstance(uploaded[0], str):
            raise TryOnProviderError(
                "Hosted Space returned an unexpected upload response.",
                status_code=502,
                error_code="TRYON_MALFORMED_RESPONSE",
            )
        return uploaded[0]

    def _parse_output_image_ref(self, data_payload: Any) -> Tuple[Optional[str], Optional[str]]:
        """Extract `(url, server_path)` from a Gradio 5 `data` completion array."""
        if not isinstance(data_payload, list) or not data_payload:
            return None, None
        first = data_payload[0]
        if isinstance(first, dict):
            url = first.get("url")
            path = first.get("path")
            return (str(url) if url else None), (str(path) if path else None)
        if isinstance(first, str):
            if first.startswith("https://"):
                return first, None
            return None, first
        return None, None

    def generate_tryon(self, request: TryOnGenerationInput) -> TryOnGenerationOutput:
        if not self._space_url:
            raise TryOnProviderError(
                "Hugging Face ZeroGPU Space is not configured. Set HF_SPACE_ID (and HF_TOKEN) in backend environment variables.",
                status_code=503,
                error_code="TRYON_NOT_CONFIGURED",
            )

        # Ensure we have garment bytes to upload privately to the Space
        garment_bytes = request.garment_image_bytes
        garment_mime = request.garment_mime_type or "image/jpeg"
        if not garment_bytes:
            if not request.garment_image_url:
                raise TryOnProviderError(
                    "Selected product does not have a usable garment image.",
                    status_code=400,
                    error_code="MISSING_GARMENT_IMAGE",
                )
            try:
                garment_bytes, garment_mime = download_image_bytes_safely(
                    request.garment_image_url, timeout_seconds=15.0
                )
            except TryOnImageError as exc:
                raise TryOnProviderError(
                    "Could not retrieve the selected product image for Virtual Try-On.",
                    status_code=exc.status_code,
                    error_code="GARMENT_FETCH_FAILED",
                ) from exc

        steps_by_mode = {"performance": 20, "balanced": 28, "quality": 38}
        num_steps = steps_by_mode.get(request.mode, 28)
        category = (
            request.garment_category
            if request.garment_category in {"tops", "bottoms", "one-pieces"}
            else "tops"
        )

        p_ext = "png" if request.person_mime_type == "image/png" else "webp" if request.person_mime_type == "image/webp" else "jpg"
        g_ext = "png" if garment_mime == "image/png" else "webp" if garment_mime == "image/webp" else "jpg"

        try:
            with httpx.Client(timeout=self._timeout) as client:
                # 1. Upload both images privately to the Space
                person_path = self._upload_file(
                    client, request.person_image_bytes, request.person_mime_type, f"person.{p_ext}"
                )
                garment_path = self._upload_file(
                    client, garment_bytes, garment_mime, f"garment.{g_ext}"
                )

                # 2. Enqueue prediction via Gradio 5 REST API
                call_payload = {
                    "data": [
                        {"path": person_path, "meta": {"_type": "gradio.FileData"}},
                        {"path": garment_path, "meta": {"_type": "gradio.FileData"}},
                        category,
                        "auto",
                        num_steps,
                    ]
                }
                call_res = client.post(
                    f"{self._space_url}/gradio_api/call/{self._api_name}",
                    headers={**self._headers(), "Content-Type": "application/json"},
                    json=call_payload,
                )
                if call_res.status_code >= 400:
                    raise self._classify_error_text(call_res.text[:400], call_res.status_code)

                event_id = call_res.json().get("event_id")
                if not event_id:
                    raise TryOnProviderError(
                        "Hosted Space did not return a queue event ID.",
                        status_code=502,
                        error_code="TRYON_MALFORMED_RESPONSE",
                    )

                # 3. Stream SSE events until 'complete' or 'error'
                sse_url = f"{self._space_url}/gradio_api/call/{self._api_name}/{event_id}"
                current_event = None
                completed_data = None
                with client.stream("GET", sse_url, headers=self._headers(), timeout=self._timeout) as stream:
                    if stream.status_code >= 400:
                        raise self._classify_error_text(f"HTTP {stream.status_code}", stream.status_code)
                    for line in stream.iter_lines():
                        if not line:
                            continue
                        if line.startswith("event:"):
                            current_event = line.split(":", 1)[1].strip().lower()
                        elif line.startswith("data:"):
                            raw_data = line.split(":", 1)[1].strip()
                            if current_event == "error":
                                logger.warning("HF Space SSE error (space=%s)", self._space_id)
                                raise self._classify_error_text(raw_data, None)
                            if current_event == "complete":
                                try:
                                    completed_data = json.loads(raw_data)
                                except json.JSONDecodeError as exc:
                                    raise TryOnProviderError(
                                        "Hosted Space returned malformed JSON output.",
                                        status_code=502,
                                        error_code="TRYON_MALFORMED_RESPONSE",
                                    ) from exc
                                break

                if completed_data is None:
                    raise TryOnProviderError(
                        "Hosted Space closed the stream before returning a generated image.",
                        status_code=502,
                        error_code="TRYON_MALFORMED_RESPONSE",
                    )

                out_url, out_path = self._parse_output_image_ref(completed_data)
                if not out_url and out_path:
                    out_url = f"{self._space_url}/gradio_api/file={out_path}"
                if not out_url:
                    raise TryOnProviderError(
                        "Hosted Space completed without returning an output image.",
                        status_code=502,
                        error_code="TRYON_MALFORMED_RESPONSE",
                    )

                # 4. Download generated image bytes securely with Space auth header
                img_res = client.get(out_url, headers=self._headers(), timeout=30.0, follow_redirects=True)
                if img_res.status_code >= 400:
                    raise self._classify_error_text(img_res.text[:200], img_res.status_code)
                img_bytes = img_res.content
                if not img_bytes:
                    raise TryOnProviderError(
                        "Generated try-on image was empty.",
                        status_code=502,
                        error_code="TRYON_MALFORMED_RESPONSE",
                    )
                ctype = (img_res.headers.get("content-type") or "image/png").split(";", 1)[0].strip().lower()
                if ctype not in {"image/png", "image/jpeg", "image/webp"}:
                    ctype = "image/png"

                return TryOnGenerationOutput(
                    image_bytes=img_bytes,
                    mime_type=ctype,
                    provider=self.name,
                    model_used=self.model_name,
                )
        except TryOnProviderError:
            raise
        except httpx.TimeoutException as exc:
            logger.warning("HF ZeroGPU Space timed out (space=%s)", self._space_id)
            raise TryOnProviderError(
                "Timed out waiting for the free Hugging Face ZeroGPU queue. Please retry in a moment.",
                status_code=504,
                error_code="TRYON_TIMEOUT",
            ) from exc
        except httpx.HTTPError as exc:
            logger.warning("HF Space HTTP error (%s)", exc.__class__.__name__)
            raise TryOnProviderError(
                "Unable to reach the hosted Hugging Face ZeroGPU Space. It may be waking up or unavailable.",
                status_code=503,
                error_code="TRYON_SPACE_UNAVAILABLE",
            ) from exc


def get_active_tryon_provider() -> Optional[VirtualTryOnProvider]:
    """Return the active configured Virtual Try-On provider, or None if unconfigured.

    In 'auto' mode, FREE hosted Hugging Face ZeroGPU is always prioritized over paid APIs.
    """
    settings = get_settings()
    pref = (settings.tryon_provider or "auto").strip().lower()

    if pref == "huggingface":
        p = HuggingFaceSpaceProvider()
        return p if p.is_configured else None
    if pref == "fal_fashn":
        p = FalFashnProvider()
        return p if p.is_configured else None
    if pref == "fashn_direct":
        p = FashnDirectProvider()
        return p if p.is_configured else None

    # Auto selection: FREE Hugging Face ZeroGPU first!
    for cls in (HuggingFaceSpaceProvider, FalFashnProvider, FashnDirectProvider):
        candidate = cls()
        if candidate.is_configured:
            return candidate
    return None
