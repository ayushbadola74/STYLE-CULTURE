"""Read-only order, payment, and inventory reconciliation script for STYLE CULTURE.

Strictly READ-ONLY: never modifies, deletes, or auto-fixes any database record.

Usage (from backend/):
  python scripts/reconcile_orders_inventory.py
  python scripts/reconcile_orders_inventory.py --stale-minutes 30 --json

Exit codes:
  0 — No discrepancies found.
  2 — One or more discrepancies detected (manual review required).
  1 — Database configuration or connection error.
"""

from __future__ import annotations

import argparse
import datetime
import json
import sys
from decimal import Decimal
from pathlib import Path
from typing import Any, Dict, List

from sqlalchemy import func, select
from sqlalchemy.orm import Session

# Ensure `backend/` is on sys.path when executed directly
BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import get_settings
from app.db.session import get_session_factory
from app.models.commerce import Payment, WebhookEvent
from app.models.order import Order


def run_reconciliation(db: Session, *, stale_minutes: int = 60) -> Dict[str, Any]:
    """Inspect orders, payments, inventory flags, and webhook events without mutating data."""
    now = datetime.datetime.now(datetime.timezone.utc)
    stale_cutoff = now - datetime.timedelta(minutes=max(1, stale_minutes))

    # 1. Paid orders without any matching paid payment record
    paid_order_ids_with_payment = set(
        db.scalars(select(Payment.order_id).where(Payment.status == "paid")).all()
    )
    paid_orders = list(
        db.scalars(select(Order).where(Order.payment_status == "paid")).all()
    )
    paid_orders_missing_payment: List[Dict[str, Any]] = [
        {
            "order_id": o.id,
            "order_number": o.order_number,
            "total_amount": str(o.total_amount),
            "razorpay_payment_id": o.razorpay_payment_id,
        }
        for o in paid_orders
        if o.id not in paid_order_ids_with_payment
    ]

    # 2. Paid payment records whose order is missing, not paid, or has mismatched amount
    all_orders_by_id = {o.id: o for o in db.scalars(select(Order)).all()}
    paid_payments = list(
        db.scalars(select(Payment).where(Payment.status == "paid")).all()
    )
    orphan_or_mismatched_payments: List[Dict[str, Any]] = []
    for p in paid_payments:
        o = all_orders_by_id.get(p.order_id)
        if o is None:
            orphan_or_mismatched_payments.append(
                {"payment_id": p.id, "order_id": p.order_id, "issue": "order_missing"}
            )
            continue
        if o.payment_status != "paid":
            orphan_or_mismatched_payments.append(
                {
                    "payment_id": p.id,
                    "order_id": o.id,
                    "order_number": o.order_number,
                    "issue": f"order_payment_status_is_{o.payment_status}",
                }
            )
        if Decimal(str(p.amount)) != Decimal(str(o.total_amount)):
            orphan_or_mismatched_payments.append(
                {
                    "payment_id": p.id,
                    "order_id": o.id,
                    "order_number": o.order_number,
                    "issue": "amount_mismatch",
                    "payment_amount": str(p.amount),
                    "order_total": str(o.total_amount),
                }
            )

    # 3. Inventory deduction / restoration inconsistencies
    inventory_inconsistencies: List[Dict[str, Any]] = []
    for o in all_orders_by_id.values():
        if o.inventory_restored and not o.inventory_deducted:
            inventory_inconsistencies.append(
                {
                    "order_id": o.id,
                    "order_number": o.order_number,
                    "issue": "restored_without_deduction",
                }
            )
        elif o.status == "cancelled" and o.inventory_deducted and not o.inventory_restored:
            inventory_inconsistencies.append(
                {
                    "order_id": o.id,
                    "order_number": o.order_number,
                    "issue": "cancelled_order_inventory_not_restored",
                }
            )
        elif (
            o.status in {"confirmed", "processing", "packed", "shipped", "out_for_delivery", "delivered"}
            and (not o.inventory_deducted or o.inventory_restored)
        ):
            inventory_inconsistencies.append(
                {
                    "order_id": o.id,
                    "order_number": o.order_number,
                    "status": o.status,
                    "issue": "active_order_invalid_inventory_flags",
                }
            )

    # 4. Orders stuck in pending payment longer than stale_minutes
    stale_pending_orders: List[Dict[str, Any]] = []
    for o in all_orders_by_id.values():
        created = o.created_at
        if created is not None and created.tzinfo is None:
            created = created.replace(tzinfo=datetime.timezone.utc)
        if (
            o.status == "pending"
            and o.payment_status == "pending"
            and created is not None
            and created <= stale_cutoff
        ):
            stale_pending_orders.append(
                {
                    "order_id": o.id,
                    "order_number": o.order_number,
                    "total_amount": str(o.total_amount),
                    "created_at": created.isoformat(),
                }
            )

    # 5. Duplicate razorpay_payment_id references across payments or orders
    dup_pay_rows = db.execute(
        select(Payment.razorpay_payment_id, func.count(Payment.id))
        .where(Payment.razorpay_payment_id.is_not(None))
        .group_by(Payment.razorpay_payment_id)
        .having(func.count(Payment.id) > 1)
    ).all()
    duplicate_payment_refs = [
        {"razorpay_payment_id": str(pid), "count": int(cnt)} for pid, cnt in dup_pay_rows
    ]

    dup_order_pay_rows = db.execute(
        select(Order.razorpay_payment_id, func.count(Order.id))
        .where(Order.razorpay_payment_id.is_not(None))
        .group_by(Order.razorpay_payment_id)
        .having(func.count(Order.id) > 1)
    ).all()
    duplicate_order_payment_refs = [
        {"razorpay_payment_id": str(pid), "order_count": int(cnt)}
        for pid, cnt in dup_order_pay_rows
    ]

    # 6. Late captures / webhook mismatches awaiting manual review
    webhook_reviews: List[Dict[str, Any]] = []
    try:
        wh_rows = db.scalars(
            select(WebhookEvent).where(
                WebhookEvent.processing_status.in_(["late_capture_review", "amount_mismatch"])
            )
        ).all()
        webhook_reviews = [
            {
                "event_id": w.event_id,
                "event_name": w.event_name,
                "status": w.processing_status,
                "razorpay_order_id": w.razorpay_order_id,
                "note": w.note,
            }
            for w in wh_rows
        ]
    except Exception:
        # Table may not exist before Migration 006 is applied
        webhook_reviews = []

    total_issues = (
        len(paid_orders_missing_payment)
        + len(orphan_or_mismatched_payments)
        + len(inventory_inconsistencies)
        + len(stale_pending_orders)
        + len(duplicate_payment_refs)
        + len(duplicate_order_payment_refs)
        + len(webhook_reviews)
    )

    return {
        "mode": "read_only",
        "checked_at": now.isoformat(),
        "stale_minutes_threshold": stale_minutes,
        "summary": {
            "total_orders": len(all_orders_by_id),
            "paid_orders": len(paid_orders),
            "paid_payment_records": len(paid_payments),
            "total_discrepancies": total_issues,
            "clean": total_issues == 0,
        },
        "discrepancies": {
            "paid_orders_missing_payment": paid_orders_missing_payment,
            "orphan_or_mismatched_payments": orphan_or_mismatched_payments,
            "inventory_inconsistencies": inventory_inconsistencies,
            "stale_pending_orders": stale_pending_orders,
            "duplicate_payment_refs": duplicate_payment_refs,
            "duplicate_order_payment_refs": duplicate_order_payment_refs,
            "webhook_manual_reviews": webhook_reviews,
        },
    }


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Read-only STYLE CULTURE order, payment, and inventory reconciliation."
    )
    parser.add_argument(
        "--stale-minutes",
        type=int,
        default=60,
        help="Flag pending orders older than this many minutes (default: 60).",
    )
    parser.add_argument(
        "--json",
        action="store_true",
        help="Output machine-readable JSON.",
    )
    args = parser.parse_args()

    settings = get_settings()
    if not settings.is_database_configured:
        print("ERROR: DATABASE_URL is not configured.", file=sys.stderr)
        return 1

    try:
        session_factory = get_session_factory()
        with session_factory() as db:
            report = run_reconciliation(db, stale_minutes=args.stale_minutes)
    except Exception as exc:
        print(f"ERROR: Reconciliation failed ({exc.__class__.__name__}).", file=sys.stderr)
        return 1

    if args.json:
        print(json.dumps(report, indent=2))
    else:
        s = report["summary"]
        print("STYLE CULTURE — Order & Inventory Reconciliation (READ-ONLY)")
        print(f"Checked at: {report['checked_at']}")
        print(
            f"Orders: {s['total_orders']} | Paid Orders: {s['paid_orders']} | "
            f"Paid Payments: {s['paid_payment_records']} | Discrepancies: {s['total_discrepancies']}"
        )
        for key, rows in report["discrepancies"].items():
            if rows:
                print(f"  [!] {key}: {len(rows)}")
            else:
                print(f"  [OK] {key}: 0")

    return 0 if report["summary"]["clean"] else 2


if __name__ == "__main__":
    raise SystemExit(main())
