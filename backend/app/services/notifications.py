"""Customer notification service: DB audit records + optional SMTP email hook.

Never claims an email was sent when SMTP is not configured.
"""

from __future__ import annotations

import logging
import smtplib
from email.message import EmailMessage
from typing import Optional

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.commerce import Notification

logger = logging.getLogger(__name__)


def _send_smtp_email(recipient: str, subject: str, body: str) -> bool:
    settings = get_settings()
    if not settings.is_smtp_configured:
        return False

    msg = EmailMessage()
    msg["From"] = settings.email_from or ""
    msg["To"] = recipient
    msg["Subject"] = subject
    msg.set_content(body)

    try:
        with smtplib.SMTP(settings.smtp_host or "", settings.smtp_port, timeout=10) as server:
            server.starttls()
            if settings.smtp_user and settings.smtp_password:
                server.login(settings.smtp_user, settings.smtp_password)
            server.send_message(msg)
        return True
    except Exception as exc:
        logger.warning("SMTP notification failed (error_type=%s)", exc.__class__.__name__)
        return False


def create_order_notification(
    db: Session,
    *,
    user_id: int,
    order_id: Optional[int],
    recipient_email: Optional[str],
    event_type: str,
    subject: str,
    message: str,
) -> Notification:
    """Persist an in-app notification and attempt SMTP email only if configured."""
    settings = get_settings()
    delivery_status = "in_app_only"
    channel = "in_app"

    if recipient_email:
        if settings.is_smtp_configured:
            channel = "email"
            delivery_status = "sent" if _send_smtp_email(recipient_email, subject, message) else "failed"
        else:
            channel = "in_app"
            delivery_status = "pending_email_config"

    note = Notification(
        user_id=user_id,
        order_id=order_id,
        event_type=event_type,
        channel=channel,
        recipient_email=recipient_email,
        subject=subject,
        message=message,
        delivery_status=delivery_status,
        is_read=False,
    )
    db.add(note)
    return note
