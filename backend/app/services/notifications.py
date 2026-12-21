"""Customer notification service: deduped DB records + multipart SMTP email with retry tracking.

Design notes for Vercel serverless:
- Never spawns an unreliable in-process background thread/worker after HTTP response.
- Never claims an email was sent when SMTP is unconfigured.
- Classifies failures as 'temporary' (retriable via admin/cron endpoint) or 'permanent'.
- Sanitizes recorded error text so credentials and customer PII never appear in logs or DB errors.
"""

from __future__ import annotations

import datetime
import logging
import smtplib
import socket
from email.message import EmailMessage
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.config import get_settings
from app.models.commerce import Notification
from app.models.order import Order
from app.models.user import User
from app.services.email_templates import render_transactional_email

logger = logging.getLogger(__name__)

DEFAULT_MAX_RETRIES = 3


def build_order_email_context(order: Order, *, note: Optional[str] = None) -> Dict[str, Any]:
    """Build a safe, template-ready context dictionary from a loaded Order ORM object."""
    items_ctx: List[Dict[str, Any]] = []
    for oi in getattr(order, "items", None) or []:
        items_ctx.append(
            {
                "name": oi.product_name_snapshot or f"Item #{oi.product_id}",
                "size": oi.size,
                "color": oi.color,
                "quantity": oi.quantity,
                "line_total": oi.line_total,
            }
        )
    user = getattr(order, "user", None)
    return {
        "customer_name": (user.name if user and user.name else "Valued Customer"),
        "order_number": order.order_number,
        "order_status": order.status,
        "payment_status": order.payment_status,
        "total_amount": order.total_amount,
        "shipping_address": order.shipping_address,
        "items": items_ctx,
        "note": note,
    }


def _classify_smtp_error(exc: Exception) -> Tuple[str, str]:
    """Return `(failure_type, safe_error_summary)` without exposing secrets or PII."""
    err_name = exc.__class__.__name__
    if isinstance(
        exc,
        (
            smtplib.SMTPAuthenticationError,
            smtplib.SMTPRecipientsRefused,
            smtplib.SMTPSenderRefused,
        ),
    ):
        return "permanent", f"{err_name}: rejected by SMTP server (check credentials/address)."

    if isinstance(exc, smtplib.SMTPResponseException):
        code = int(getattr(exc, "smtp_code", 0) or 0)
        if 500 <= code < 600:
            return "permanent", f"{err_name} (SMTP {code}): permanent rejection."
        return "temporary", f"{err_name} (SMTP {code}): transient failure."

    if isinstance(
        exc,
        (
            smtplib.SMTPConnectError,
            smtplib.SMTPServerDisconnected,
            socket.timeout,
            TimeoutError,
            ConnectionError,
            OSError,
        ),
    ):
        return "temporary", f"{err_name}: transient network/SMTP error."

    return "temporary", f"{err_name}: unexpected delivery error."


def _send_smtp_email(
    recipient: str, subject: str, plain_text: str, html_body: str
) -> Tuple[bool, Optional[str], Optional[str]]:
    """Attempt SMTP delivery. Returns `(ok, failure_type, safe_error)`."""
    settings = get_settings()
    if not settings.is_smtp_configured:
        return False, "temporary", "SMTP is not configured."

    msg = EmailMessage()
    msg["From"] = settings.email_from or ""
    msg["To"] = recipient
    msg["Subject"] = subject
    msg.set_content(plain_text)
    msg.add_alternative(html_body, subtype="html")

    try:
        with smtplib.SMTP(settings.smtp_host or "", settings.smtp_port, timeout=10) as server:
            server.ehlo()
            server.starttls()
            server.ehlo()
            if settings.smtp_user and settings.smtp_password:
                server.login(settings.smtp_user, settings.smtp_password)
            server.send_message(msg)
        return True, None, None
    except Exception as exc:
        failure_type, safe_error = _classify_smtp_error(exc)
        logger.warning(
            "SMTP notification failed (failure_type=%s, error_type=%s)",
            failure_type,
            exc.__class__.__name__,
        )
        return False, failure_type, safe_error


def create_order_notification(
    db: Session,
    *,
    user_id: int,
    order_id: Optional[int],
    recipient_email: Optional[str],
    event_type: str,
    subject: str,
    message: str,
    dedupe_key: Optional[str] = None,
    context: Optional[Dict[str, Any]] = None,
    max_retries: int = DEFAULT_MAX_RETRIES,
) -> Notification:
    """Persist a deduped notification and attempt HTML+text SMTP delivery if configured."""
    if dedupe_key:
        existing = db.scalar(
            select(Notification).where(Notification.dedupe_key == dedupe_key)
        )
        if existing is not None:
            return existing

    settings = get_settings()
    now = datetime.datetime.now(datetime.timezone.utc)
    delivery_status = "in_app_only"
    channel = "in_app"
    retry_count = 0
    failure_type: Optional[str] = None
    last_error: Optional[str] = None
    last_attempt_at: Optional[datetime.datetime] = None
    sent_at: Optional[datetime.datetime] = None

    if recipient_email:
        if settings.is_smtp_configured:
            channel = "email"
            retry_count = 1
            last_attempt_at = now
            plain_text, html_body = render_transactional_email(
                event_type=event_type,
                subject=subject,
                message=message,
                context=context,
            )
            ok, f_type, safe_err = _send_smtp_email(
                recipient_email, subject, plain_text, html_body
            )
            if ok:
                delivery_status = "sent"
                sent_at = now
            else:
                failure_type = f_type
                last_error = safe_err
                if f_type == "temporary" and retry_count < max_retries:
                    delivery_status = "pending_retry"
                else:
                    delivery_status = "failed"
        else:
            channel = "in_app"
            delivery_status = "pending_email_config"

    note = Notification(
        user_id=user_id,
        order_id=order_id,
        dedupe_key=dedupe_key,
        event_type=event_type,
        channel=channel,
        recipient_email=recipient_email,
        subject=subject,
        message=message,
        delivery_status=delivery_status,
        retry_count=retry_count,
        max_retries=max_retries,
        failure_type=failure_type,
        last_error=last_error,
        last_attempt_at=last_attempt_at,
        sent_at=sent_at,
        is_read=False,
    )
    db.add(note)
    return note


def retry_pending_notifications(
    db: Session, *, batch_size: int = 25, include_unconfigured: bool = False
) -> Dict[str, Any]:
    """Process retriable email notifications synchronously (safe for Vercel Cron / Admin POST).

    Never retries 'permanent' failures or rows that have exhausted max_retries.
    """
    settings = get_settings()
    if not settings.is_smtp_configured:
        return {
            "smtp_configured": False,
            "attempted": 0,
            "sent": 0,
            "pending_retry": 0,
            "failed": 0,
            "message": "SMTP is not configured. Configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, and EMAIL_FROM before retrying.",
        }

    statuses = ["pending_retry"]
    if include_unconfigured:
        statuses.append("pending_email_config")

    candidates = list(
        db.scalars(
            select(Notification)
            .where(
                Notification.delivery_status.in_(statuses),
                Notification.recipient_email.is_not(None),
                Notification.retry_count < Notification.max_retries,
            )
            .order_by(Notification.created_at.asc(), Notification.id.asc())
            .limit(max(1, min(batch_size, 100)))
        ).all()
    )

    attempted = sent = pending_retry = failed = 0
    now = datetime.datetime.now(datetime.timezone.utc)

    for note in candidates:
        if note.failure_type == "permanent":
            note.delivery_status = "failed"
            continue

        context: Dict[str, Any] = {}
        if note.order_id is not None:
            order = db.scalars(
                select(Order)
                .options(joinedload(Order.items), joinedload(Order.user))
                .where(Order.id == note.order_id)
            ).unique().first()
            if order is not None:
                context = build_order_email_context(order)
        if "customer_name" not in context:
            user = db.scalar(select(User).where(User.id == note.user_id))
            context["customer_name"] = user.name if user and user.name else "Valued Customer"

        plain_text, html_body = render_transactional_email(
            event_type=note.event_type,
            subject=note.subject,
            message=note.message,
            context=context,
        )

        attempted += 1
        note.channel = "email"
        note.retry_count += 1
        note.last_attempt_at = now
        ok, f_type, safe_err = _send_smtp_email(
            note.recipient_email or "", note.subject, plain_text, html_body
        )
        if ok:
            note.delivery_status = "sent"
            note.sent_at = now
            note.failure_type = None
            note.last_error = None
            sent += 1
        else:
            note.failure_type = f_type
            note.last_error = safe_err
            if f_type == "temporary" and note.retry_count < note.max_retries:
                note.delivery_status = "pending_retry"
                pending_retry += 1
            else:
                note.delivery_status = "failed"
                failed += 1

    if candidates:
        db.commit()

    return {
        "smtp_configured": True,
        "attempted": attempted,
        "sent": sent,
        "pending_retry": pending_retry,
        "failed": failed,
        "message": f"Processed {attempted} notification(s): {sent} sent, {pending_retry} queued for retry, {failed} failed.",
    }
