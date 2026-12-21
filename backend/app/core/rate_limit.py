"""Rate limiter for sensitive checkout, payment, and webhook endpoints.

Uses Upstash Redis REST API (distributed across serverless instances) when
UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are configured, and falls
back cleanly to a per-process in-memory sliding window otherwise.
"""

from __future__ import annotations

import logging
import threading
import time
from collections import defaultdict, deque
from typing import Deque, Dict, Optional

import httpx
from fastapi import HTTPException, Request, status

from app.core.config import get_settings

logger = logging.getLogger(__name__)

_LOCK = threading.Lock()
_BUCKETS: Dict[str, Deque[float]] = defaultdict(deque)


def get_rate_limiter_backend() -> str:
    """Return the active rate limiter backend name without exposing credentials."""
    settings = get_settings()
    return "upstash_redis" if settings.is_redis_rate_limit_configured else "in_memory"


def _check_upstash_redis(bucket_key: str, max_requests: int, window_seconds: int) -> Optional[bool]:
    """Increment a fixed-window counter via Upstash Redis REST pipeline.

    Returns True (allowed), False (rate-limited), or None (Redis unavailable -> fallback).
    """
    settings = get_settings()
    if not settings.is_redis_rate_limit_configured:
        return None

    url = f"{settings.upstash_redis_rest_url}/pipeline"
    headers = {
        "Authorization": f"Bearer {settings.upstash_redis_rest_token}",
        "Content-Type": "application/json",
    }
    window_bucket = int(time.time() // window_seconds)
    redis_key = f"sc:rl:{bucket_key}:{window_bucket}"
    commands = [
        ["INCR", redis_key],
        ["EXPIRE", redis_key, str(window_seconds + 5)],
    ]
    try:
        with httpx.Client(timeout=2.0) as client:
            res = client.post(url, headers=headers, json=commands)
        if res.status_code != 200:
            logger.warning("Upstash rate limit check failed (status=%s); falling back.", res.status_code)
            return None
        data = res.json()
        count = int(data[0].get("result", 0))
        return count <= max_requests
    except Exception as exc:
        logger.warning("Upstash rate limit unavailable (%s); falling back to memory.", exc.__class__.__name__)
        return None


def _check_in_memory(bucket_key: str, max_requests: int, window_seconds: int) -> bool:
    now = time.monotonic()
    cutoff = now - window_seconds
    with _LOCK:
        dq = _BUCKETS[bucket_key]
        while dq and dq[0] <= cutoff:
            dq.popleft()
        if len(dq) >= max_requests:
            return False
        dq.append(now)
        return True


def rate_limit(key_prefix: str, max_requests: int = 20, window_seconds: int = 60):
    def _dependency(request: Request) -> None:
        client_ip = (
            request.headers.get("x-forwarded-for", "").split(",")[0].strip()
            or (request.client.host if request.client else "unknown")
        )
        bucket_key = f"{key_prefix}:{client_ip}"
        allowed = _check_upstash_redis(bucket_key, max_requests, window_seconds)
        if allowed is None:
            allowed = _check_in_memory(bucket_key, max_requests, window_seconds)

        if not allowed:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many requests. Please wait a moment and try again.",
            )

    return _dependency
