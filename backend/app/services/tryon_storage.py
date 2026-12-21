"""Private temporary image storage, TTL cleanup, and strict image validation for Virtual Try-On.

Privacy & Security:
- Uploaded user photographs are NEVER saved to disk or any public bucket; they are validated
  in memory, encoded as a data URI for the external AI provider request, and discarded.
- Generated try-on outputs are saved privately inside the OS temp directory with owner metadata
  (`user_id`), served ONLY via authenticated ownership-checked endpoints with `Cache-Control: private, no-store`,
  and automatically purged once `expires_at` passes.
"""

from __future__ import annotations

import base64
import datetime
import io
import ipaddress
import json
import logging
import socket
import tempfile
import time
from pathlib import Path
from typing import Optional, Tuple
from urllib.parse import urlparse

import httpx

logger = logging.getLogger(__name__)

ALLOWED_TRYON_MIMES = {"image/jpeg", "image/png", "image/webp"}
PRIVATE_STORE_DIR = Path(tempfile.gettempdir()) / "styleculture_tryon_private"
_EXT_BY_MIME = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}
_MIME_BY_EXT = {v: k for k, v in _EXT_BY_MIME.items()}


class TryOnImageError(Exception):
    def __init__(self, message: str, status_code: int = 400, error_code: str = "INVALID_IMAGE") -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.error_code = error_code


def to_data_url(image_bytes: bytes, mime_type: str) -> str:
    b64 = base64.b64encode(image_bytes).decode("ascii")
    return f"data:{mime_type};base64,{b64}"


def validate_tryon_photo(
    image_bytes: bytes,
    declared_content_type: Optional[str],
    *,
    max_bytes: int,
    min_dimension_px: int = 256,
) -> Tuple[bytes, str, int, int]:
    """Validate format, size, magic bytes, integrity, and dimensions of an uploaded photo.

    Returns `(bytes, normalized_mime_type, width, height)`.
    """
    if not image_bytes:
        raise TryOnImageError("Uploaded photograph is empty.")
    if len(image_bytes) > max_bytes:
        max_mb = max_bytes / (1024 * 1024)
        raise TryOnImageError(f"Photograph exceeds the maximum allowed size of {max_mb:.1f} MB.")

    mime = (declared_content_type or "").split(";", 1)[0].strip().lower()
    if mime == "image/jpg":
        mime = "image/jpeg"
    if mime not in ALLOWED_TRYON_MIMES:
        raise TryOnImageError(
            "Unsupported image format. Please upload a JPG, JPEG, PNG, or WEBP photograph."
        )

    is_jpeg = image_bytes.startswith(b"\xff\xd8\xff")
    is_png = image_bytes.startswith(b"\x89PNG\r\n\x1a\n")
    is_webp = (
        len(image_bytes) >= 12
        and image_bytes[:4] == b"RIFF"
        and image_bytes[8:12] == b"WEBP"
    )
    if (
        (mime == "image/jpeg" and not is_jpeg)
        or (mime == "image/png" and not is_png)
        or (mime == "image/webp" and not is_webp)
    ):
        raise TryOnImageError(
            "Uploaded file content does not match its declared image format."
        )

    width = 0
    height = 0
    try:
        from PIL import Image

        with Image.open(io.BytesIO(image_bytes)) as img:
            img.verify()
        with Image.open(io.BytesIO(image_bytes)) as img:
            width, height = img.size
            fmt = (img.format or "").upper()
            if fmt not in {"JPEG", "PNG", "WEBP"}:
                raise TryOnImageError("Decoded image format is not supported.")
    except TryOnImageError:
        raise
    except ImportError:
        logger.warning("Pillow not installed; skipping pixel integrity check.")
        return image_bytes, mime, 0, 0
    except Exception as exc:
        raise TryOnImageError(
            "Uploaded file could not be decoded as a valid image. Please try another photograph."
        ) from exc

    if width < min_dimension_px or height < min_dimension_px:
        raise TryOnImageError(
            f"Image resolution ({width}x{height}) is too low. Please upload a clear photo at least {min_dimension_px}x{min_dimension_px} px."
        )

    if width > 6000 or height > 6000:
        raise TryOnImageError(
            "Image resolution is excessively large (max 6000x6000 px). Please resize and try again."
        )

    return image_bytes, mime, width, height


def _assert_safe_public_https_url(url: str) -> None:
    """Prevent SSRF when downloading product or provider-generated images."""
    parsed = urlparse(url)
    if parsed.scheme != "https" or not parsed.hostname:
        raise TryOnImageError("Only valid HTTPS image URLs are allowed.", status_code=400)
    host = parsed.hostname.strip().lower()
    if host in {"localhost", "127.0.0.1", "::1"} or host.endswith(".local"):
        raise TryOnImageError("Image host is not permitted.", status_code=400)
    try:
        addr_info = socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)
        for info in addr_info:
            ip = ipaddress.ip_address(info[4][0])
            if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
                raise TryOnImageError("Image host resolves to a restricted address.", status_code=400)
    except TryOnImageError:
        raise
    except OSError as exc:
        raise TryOnImageError("Could not resolve image host.", status_code=502) from exc


def download_image_bytes_safely(
    url: str, *, max_bytes: int = 12 * 1024 * 1024, timeout_seconds: float = 20.0
) -> Tuple[bytes, str]:
    """Download an HTTPS raster image safely with SSRF guard, content-type, and byte cap."""
    _assert_safe_public_https_url(url)
    try:
        with httpx.Client(timeout=timeout_seconds, follow_redirects=True) as client:
            res = client.get(url)
    except httpx.TimeoutException as exc:
        raise TryOnImageError(
            "Timed out while downloading garment/result image.", status_code=504
        ) from exc
    except httpx.HTTPError as exc:
        raise TryOnImageError(
            "Failed to retrieve image from remote host.", status_code=502
        ) from exc

    if res.status_code >= 400:
        raise TryOnImageError(
            f"Remote image host returned HTTP {res.status_code}.", status_code=502
        )

    content = res.content
    if not content or len(content) > max_bytes:
        raise TryOnImageError("Downloaded image is empty or exceeds size limit.", status_code=502)

    ctype = (res.headers.get("content-type") or "").split(";", 1)[0].strip().lower()
    if ctype == "image/jpg":
        ctype = "image/jpeg"
    if ctype not in ALLOWED_TRYON_MIMES:
        # Infer from magic bytes if server omitted proper content-type
        if content.startswith(b"\xff\xd8\xff"):
            ctype = "image/jpeg"
        elif content.startswith(b"\x89PNG\r\n\x1a\n"):
            ctype = "image/png"
        elif len(content) >= 12 and content[:4] == b"RIFF" and content[8:12] == b"WEBP":
            ctype = "image/webp"
        else:
            raise TryOnImageError("Downloaded file is not a supported image format.", status_code=502)

    return content, ctype


# ---------------------------------------------------------------------------
# PRIVATE TEMPORARY RESULT STORAGE WITH TTL AUTO-CLEANUP
# ---------------------------------------------------------------------------


def _ensure_private_dir() -> Path:
    PRIVATE_STORE_DIR.mkdir(parents=True, exist_ok=True)
    return PRIVATE_STORE_DIR


def cleanup_expired_tryon_files() -> int:
    """Opportunistically delete expired private try-on result files and metadata."""
    if not PRIVATE_STORE_DIR.exists():
        return 0
    now = time.time()
    removed = 0
    for meta_path in list(PRIVATE_STORE_DIR.glob("*.meta.json")):
        try:
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
            expires_ts = float(meta.get("expires_at_ts", 0))
            if expires_ts <= now:
                img_file = PRIVATE_STORE_DIR / str(meta.get("filename", ""))
                if img_file.exists() and img_file.parent == PRIVATE_STORE_DIR:
                    img_file.unlink(missing_ok=True)
                meta_path.unlink(missing_ok=True)
                removed += 1
        except Exception:
            meta_path.unlink(missing_ok=True)
    return removed


def store_private_tryon_result(
    *,
    job_id: str,
    user_id: int,
    image_bytes: bytes,
    mime_type: str,
    retention_hours: int = 24,
) -> datetime.datetime:
    """Persist a generated result privately with owner metadata and expiry timestamp."""
    cleanup_expired_tryon_files()
    base = _ensure_private_dir()
    ext = _EXT_BY_MIME.get(mime_type, ".png")
    filename = f"{job_id}{ext}"
    expires_at = datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(
        hours=max(1, retention_hours)
    )
    (base / filename).write_bytes(image_bytes)
    (base / f"{job_id}.meta.json").write_text(
        json.dumps(
            {
                "job_id": job_id,
                "user_id": int(user_id),
                "filename": filename,
                "mime_type": mime_type,
                "expires_at_ts": expires_at.timestamp(),
            }
        ),
        encoding="utf-8",
    )
    return expires_at


def load_private_tryon_result(
    *, job_id: str, user_id: int
) -> Optional[Tuple[bytes, str]]:
    """Return `(image_bytes, mime_type)` only if file exists, is unexpired, and owned by `user_id`."""
    cleanup_expired_tryon_files()
    safe_id = "".join(c for c in job_id if c.isalnum() or c in {"-", "_"})
    if not safe_id or safe_id != job_id:
        return None
    meta_path = PRIVATE_STORE_DIR / f"{safe_id}.meta.json"
    if not meta_path.exists():
        return None
    try:
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
    except Exception:
        return None

    if int(meta.get("user_id", -1)) != int(user_id):
        raise PermissionError("You do not have access to this generated image.")

    img_path = PRIVATE_STORE_DIR / str(meta.get("filename", ""))
    if not img_path.exists() or img_path.parent != PRIVATE_STORE_DIR:
        return None

    mime = str(meta.get("mime_type") or _MIME_BY_EXT.get(img_path.suffix.lower(), "image/png"))
    return img_path.read_bytes(), mime


def delete_private_tryon_result(*, job_id: str, user_id: int) -> bool:
    """Delete a user's private generated try-on image immediately."""
    safe_id = "".join(c for c in job_id if c.isalnum() or c in {"-", "_"})
    if not safe_id or safe_id != job_id:
        return False
    meta_path = PRIVATE_STORE_DIR / f"{safe_id}.meta.json"
    if not meta_path.exists():
        return False
    try:
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
    except Exception:
        return False
    if int(meta.get("user_id", -1)) != int(user_id):
        raise PermissionError("You do not have access to delete this generated image.")
    img_path = PRIVATE_STORE_DIR / str(meta.get("filename", ""))
    if img_path.exists() and img_path.parent == PRIVATE_STORE_DIR:
        img_path.unlink(missing_ok=True)
    meta_path.unlink(missing_ok=True)
    return True
