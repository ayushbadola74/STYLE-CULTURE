"""Responsive editorial HTML & plain-text transactional email templates for STYLE CULTURE.

Palette: Ivory (#F7F7F5), Warm Stone (#EFEDE8), Charcoal (#181818), Muted Slate (#6B6A66).
Never includes passwords, API secrets, signatures, or sensitive payment credentials.
"""

from __future__ import annotations

import html
from decimal import Decimal
from typing import Any, Dict, Iterable, List, Optional, Tuple


def _fmt_inr(value: Any) -> str:
    try:
        dec = Decimal(str(value))
        return f"₹{dec:,.2f}"
    except Exception:
        return "—"


def _esc(value: Any, fallback: str = "") -> str:
    if value is None:
        return fallback
    return html.escape(str(value), quote=True)


_EVENT_COPY: Dict[str, Tuple[str, str, str]] = {
    "welcome": (
        "WELCOME",
        "Welcome to STYLE CULTURE",
        "Your wardrobe account is ready. Explore curated pieces, build looks around your budget, and get personalized AI styling tailored to you.",
    ),
    "order_created": (
        "ORDER RECEIVED",
        "We've Received Your Order",
        "Thank you for shopping with STYLE CULTURE. Your order has been recorded and is awaiting payment confirmation.",
    ),
    "order_confirmed": (
        "ORDER CONFIRMED",
        "Your Order Is Confirmed",
        "Your order has been confirmed by our team and is being prepared with care.",
    ),
    "payment_succeeded": (
        "PAYMENT CONFIRMED",
        "Payment Received Successfully",
        "Thank you — your payment has been verified securely on our server and your order is confirmed.",
    ),
    "payment_failed": (
        "PAYMENT UPDATE",
        "Payment Could Not Be Completed",
        "We could not verify or complete the payment for your order. No charge was confirmed, and any eligible reserved inventory has been released.",
    ),
    "order_shipped": (
        "IN TRANSIT",
        "Your Order Has Shipped",
        "Your STYLE CULTURE parcel has left our dispatch desk and is on its way to you.",
    ),
    "order_out_for_delivery": (
        "OUT FOR DELIVERY",
        "Arriving Today",
        "Your order is out for delivery. Please keep your phone handy for the delivery partner.",
    ),
    "order_delivered": (
        "DELIVERED",
        "Your Order Has Been Delivered",
        "We hope you love your new pieces. If anything isn't quite right, you can submit a return request from your dashboard.",
    ),
    "order_cancelled": (
        "ORDER CANCELLED",
        "Your Order Has Been Cancelled",
        "This order has been cancelled and any eligible reserved inventory has been restored.",
    ),
    "return_requested": (
        "RETURN REQUEST",
        "Return Request Received",
        "We've received your return request. Our team is reviewing it and will share the next steps shortly.",
    ),
    "order_returned": (
        "RETURN PROCESSED",
        "Your Return Has Been Processed",
        "Your return has been completed by our store team.",
    ),
}


def _normalize_items(items: Optional[Iterable[Dict[str, Any]]]) -> List[Dict[str, Any]]:
    if not items:
        return []
    out: List[Dict[str, Any]] = []
    for raw in items:
        if not isinstance(raw, dict):
            continue
        out.append(
            {
                "name": str(raw.get("name") or "Item"),
                "variant": " · ".join(
                    p for p in (raw.get("size"), raw.get("color")) if p
                ),
                "quantity": int(raw.get("quantity") or 1),
                "line_total": raw.get("line_total"),
            }
        )
    return out


def render_transactional_email(
    *,
    event_type: str,
    subject: str,
    message: str,
    context: Optional[Dict[str, Any]] = None,
) -> Tuple[str, str]:
    """Return `(plain_text, html_body)` for a transactional email."""
    ctx = context or {}
    eyebrow, default_heading, default_intro = _EVENT_COPY.get(
        event_type,
        ("STYLE CULTURE", subject or "Order Update", message),
    )

    customer_name = str(ctx.get("customer_name") or "Valued Customer").strip()
    order_number = ctx.get("order_number")
    order_status = ctx.get("order_status")
    payment_status = ctx.get("payment_status")
    total_amount = ctx.get("total_amount")
    shipping_address = ctx.get("shipping_address")
    note = ctx.get("note")
    items = _normalize_items(ctx.get("items"))

    # --- Plain-text fallback ---
    text_lines: List[str] = [
        "STYLE CULTURE",
        "Style that fits you. And your budget.",
        "=" * 44,
        "",
        f"Hello {customer_name},",
        "",
        default_heading,
        default_intro,
        "",
        message,
    ]
    if order_number:
        text_lines.append("")
        text_lines.append(f"Order Number: {order_number}")
    if order_status:
        text_lines.append(f"Order Status: {str(order_status).replace('_', ' ').title()}")
    if payment_status:
        text_lines.append(f"Payment Status: {str(payment_status).replace('_', ' ').title()}")
    if total_amount is not None:
        text_lines.append(f"Order Total: {_fmt_inr(total_amount)}")
    if shipping_address:
        text_lines.append(f"Delivery Address: {shipping_address}")
    if note:
        text_lines.append(f"Note: {note}")

    if items:
        text_lines.append("")
        text_lines.append("Purchased Items:")
        for it in items:
            variant_txt = f" ({it['variant']})" if it["variant"] else ""
            price_txt = f" — {_fmt_inr(it['line_total'])}" if it["line_total"] is not None else ""
            text_lines.append(f"  - {it['name']}{variant_txt} x{it['quantity']}{price_txt}")

    text_lines.extend(
        [
            "",
            "-" * 44,
            "STYLE CULTURE · https://styleculture.vercel.app",
            "This is a transactional email related to your account or order.",
        ]
    )
    plain_text = "\n".join(text_lines)

    # --- Responsive Editorial HTML ---
    meta_rows = []
    if order_number:
        meta_rows.append(("Order Number", _esc(order_number)))
    if order_status:
        meta_rows.append(("Order Status", _esc(str(order_status).replace("_", " ").title())))
    if payment_status:
        meta_rows.append(("Payment Status", _esc(str(payment_status).replace("_", " ").title())))
    if total_amount is not None:
        meta_rows.append(("Order Total", _esc(_fmt_inr(total_amount))))

    meta_html = ""
    if meta_rows:
        rows_markup = "".join(
            f"""
            <tr>
              <td style="padding:8px 0;color:#6B6A66;font-size:12px;letter-spacing:0.06em;text-transform:uppercase;border-bottom:1px solid #E3E0D8;">{label}</td>
              <td style="padding:8px 0;color:#181818;font-size:13px;font-weight:600;text-align:right;border-bottom:1px solid #E3E0D8;">{val}</td>
            </tr>"""
            for label, val in meta_rows
        )
        meta_html = f"""
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:24px 0 8px 0;background:#EFEDE8;border-radius:6px;padding:16px 20px;">
          {rows_markup}
        </table>"""

    items_html = ""
    if items:
        item_rows = "".join(
            f"""
            <tr>
              <td style="padding:10px 0;border-bottom:1px solid #ECEAE3;color:#181818;font-size:13px;line-height:1.45;">
                <strong>{_esc(it['name'])}</strong>
                {f'<div style="color:#6B6A66;font-size:12px;margin-top:2px;">{_esc(it["variant"])}</div>' if it["variant"] else ""}
              </td>
              <td style="padding:10px 8px;border-bottom:1px solid #ECEAE3;color:#6B6A66;font-size:12px;text-align:center;white-space:nowrap;">×{it["quantity"]}</td>
              <td style="padding:10px 0;border-bottom:1px solid #ECEAE3;color:#181818;font-size:13px;font-weight:600;text-align:right;white-space:nowrap;">{_esc(_fmt_inr(it["line_total"])) if it["line_total"] is not None else ""}</td>
            </tr>"""
            for it in items
        )
        items_html = f"""
        <div style="margin-top:24px;">
          <div style="font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#6B6A66;margin-bottom:8px;">Order Summary</div>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
            {item_rows}
          </table>
        </div>"""

    address_html = ""
    if shipping_address:
        address_html = f"""
        <div style="margin-top:20px;padding:14px 16px;border-left:2px solid #181818;background:#FAFAF8;">
          <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#6B6A66;margin-bottom:4px;">Delivery Address</div>
          <div style="font-size:13px;color:#2E2D2A;line-height:1.5;">{_esc(shipping_address)}</div>
        </div>"""

    note_html = ""
    if note:
        note_html = f"""
        <p style="margin:16px 0 0 0;font-size:13px;color:#4B4A46;line-height:1.6;">
          <strong>Note:</strong> {_esc(note)}
        </p>"""

    html_body = f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>{_esc(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#EFEDE8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;color:#181818;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#EFEDE8;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#F7F7F5;border:1px solid #DFDDD5;border-radius:8px;overflow:hidden;">
          <tr>
            <td style="padding:28px 32px;background-color:#181818;color:#F7F7F5;text-align:center;">
              <div style="font-family:Georgia,'Times New Roman',serif;font-size:22px;letter-spacing:0.22em;text-transform:uppercase;">STYLE CULTURE</div>
              <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#CFCBC1;margin-top:6px;">Style that fits you. And your budget.</div>
            </td>
          </tr>
          <tr>
            <td style="padding:36px 32px 28px 32px;">
              <div style="font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#6B6A66;margin-bottom:10px;">{_esc(eyebrow)}</div>
              <h1 style="margin:0 0 14px 0;font-family:Georgia,'Times New Roman',serif;font-size:28px;font-weight:400;line-height:1.25;color:#181818;">{_esc(default_heading)}</h1>
              <p style="margin:0 0 12px 0;font-size:14px;color:#3A3936;line-height:1.6;">Hello {_esc(customer_name)},</p>
              <p style="margin:0 0 12px 0;font-size:14px;color:#3A3936;line-height:1.65;">{_esc(default_intro)}</p>
              <p style="margin:0;font-size:14px;color:#181818;line-height:1.65;">{_esc(message)}</p>
              {meta_html}
              {items_html}
              {address_html}
              {note_html}
              <div style="margin-top:28px;text-align:center;">
                <a href="https://styleculture.vercel.app" style="display:inline-block;padding:12px 28px;background-color:#181818;color:#F7F7F5;text-decoration:none;font-size:12px;letter-spacing:0.14em;text-transform:uppercase;border-radius:4px;">Visit STYLE CULTURE</a>
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px;background-color:#EFEDE8;border-top:1px solid #DFDDD5;text-align:center;">
              <p style="margin:0;font-size:11px;color:#6B6A66;line-height:1.5;">
                You received this transactional email regarding your STYLE CULTURE account or order.<br>
                Never share passwords or payment secrets with anyone.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""

    return plain_text, html_body
