"""Razorpay payment integration (TEST MODE first; HMAC-SHA256 verification).

Never exposes RAZORPAY_KEY_SECRET or fabricates fake payment success when unconfigured.
"""

from __future__ import annotations

import hashlib
import hmac
import logging
from decimal import Decimal
from typing import Any, Dict

import httpx

from app.core.config import get_settings

logger = logging.getLogger(__name__)
RAZORPAY_API_BASE = "https://api.razorpay.com/v1"


class RazorpayError(Exception):
    def __init__(self, message: str, status_code: int = 502, error_code: str = "PAYMENT_ERROR") -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.error_code = error_code


def to_paise(amount_inr: Decimal) -> int:
    return int((Decimal(amount_inr) * Decimal("100")).quantize(Decimal("1")))


def create_razorpay_order(
    *, amount_inr: Decimal, receipt: str, notes: Dict[str, str] | None = None
) -> Dict[str, Any]:
    """Create a Razorpay order via the official REST API (HTTP Basic Auth)."""
    settings = get_settings()
    if not settings.is_razorpay_configured:
        raise RazorpayError(
            "Razorpay is not configured on the server. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET (TEST mode) in backend environment.",
            status_code=503,
            error_code="RAZORPAY_NOT_CONFIGURED",
        )

    payload: Dict[str, Any] = {
        "amount": to_paise(amount_inr),
        "currency": "INR",
        "receipt": receipt[:40],
        "payment_capture": 1,
    }
    if notes:
        payload["notes"] = notes

    try:
        with httpx.Client(timeout=15.0) as client:
            res = client.post(
                f"{RAZORPAY_API_BASE}/orders",
                auth=(settings.razorpay_key_id or "", settings.razorpay_key_secret or ""),
                json=payload,
            )
    except httpx.TimeoutException as exc:
        logger.warning("Razorpay order creation timed out.")
        raise RazorpayError(
            "Payment gateway timed out while creating order. Please retry.",
            status_code=504,
            error_code="RAZORPAY_TIMEOUT",
        ) from exc
    except httpx.HTTPError as exc:
        logger.warning("Razorpay HTTP error: %s", exc.__class__.__name__)
        raise RazorpayError(
            "Unable to reach Razorpay payment gateway.",
            status_code=502,
            error_code="RAZORPAY_UNAVAILABLE",
        ) from exc

    if res.status_code >= 400:
        logger.warning("Razorpay rejected order creation (status=%s)", res.status_code)
        raise RazorpayError(
            "Payment gateway rejected order creation. Verify Razorpay TEST credentials.",
            status_code=502,
            error_code="RAZORPAY_ORDER_FAILED",
        )

    data = res.json()
    if not data.get("id"):
        raise RazorpayError(
            "Unexpected response from payment gateway.",
            status_code=502,
            error_code="RAZORPAY_MALFORMED_RESPONSE",
        )
    return data


def verify_payment_signature(
    *, razorpay_order_id: str, razorpay_payment_id: str, razorpay_signature: str
) -> bool:
    """Constant-time HMAC-SHA256 verification of Razorpay Checkout signature."""
    settings = get_settings()
    if not settings.razorpay_key_secret:
        return False
    message = f"{razorpay_order_id}|{razorpay_payment_id}".encode("utf-8")
    expected = hmac.new(
        settings.razorpay_key_secret.encode("utf-8"), message, hashlib.sha256
    ).hexdigest()
    return hmac.compare_digest(expected, (razorpay_signature or "").strip())


def verify_webhook_signature(*, raw_body: bytes, received_signature: str) -> bool:
    """Constant-time HMAC-SHA256 verification of Razorpay webhook payload."""
    settings = get_settings()
    secret = settings.razorpay_webhook_secret
    if not secret or not received_signature:
        return False
    expected = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, received_signature.strip())


def fetch_razorpay_payment(payment_id: str) -> Dict[str, Any]:
    """Fetch authoritative payment details (amount, currency, status, order_id) from Razorpay."""
    settings = get_settings()
    if not settings.is_razorpay_configured:
        raise RazorpayError(
            "Razorpay is not configured on the server.",
            status_code=503,
            error_code="RAZORPAY_NOT_CONFIGURED",
        )
    try:
        with httpx.Client(timeout=15.0) as client:
            res = client.get(
                f"{RAZORPAY_API_BASE}/payments/{payment_id}",
                auth=(settings.razorpay_key_id or "", settings.razorpay_key_secret or ""),
            )
    except httpx.TimeoutException as exc:
        logger.warning("Razorpay payment lookup timed out.")
        raise RazorpayError(
            "Payment gateway timed out while confirming payment details.",
            status_code=504,
            error_code="RAZORPAY_TIMEOUT",
        ) from exc
    except httpx.HTTPError as exc:
        logger.warning("Razorpay payment lookup HTTP error: %s", exc.__class__.__name__)
        raise RazorpayError(
            "Unable to reach Razorpay payment gateway.",
            status_code=502,
            error_code="RAZORPAY_UNAVAILABLE",
        ) from exc

    if res.status_code >= 400:
        logger.warning("Razorpay payment lookup rejected (status=%s)", res.status_code)
        raise RazorpayError(
            "Payment gateway could not confirm this payment ID.",
            status_code=502,
            error_code="RAZORPAY_PAYMENT_LOOKUP_FAILED",
        )
    return res.json()
