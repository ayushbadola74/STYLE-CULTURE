"""Protected Admin Order Management routes."""

from __future__ import annotations

import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.auth import require_admin
from app.db.session import get_db
from app.models.order import Order
from app.models.user import User
from app.schemas.commerce import (
    AdminOrderStatusUpdateRequest,
    OrderCancelRequest,
    OrderDetailResponse,
)
from app.schemas.common import PaginatedResponse
from app.services.notifications import create_order_notification
from app.services.order_service import (
    ADMIN_CANCELLABLE_STATUSES,
    load_order_full,
    record_status_history,
    restore_order_inventory,
    serialize_order_detail,
)

router = APIRouter(
    prefix="/api/admin/orders",
    tags=["Admin Order Management"],
    dependencies=[Depends(require_admin)],
)


@router.get("", response_model=PaginatedResponse[OrderDetailResponse])
def admin_list_orders(
    search: Optional[str] = Query(default=None, max_length=120),
    order_status: Optional[str] = Query(default=None, alias="status"),
    payment_status: Optional[str] = Query(default=None),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
):
    filters = []
    if order_status and order_status.strip().lower() != "all":
        filters.append(Order.status == order_status.strip().lower())
    if payment_status and payment_status.strip().lower() != "all":
        filters.append(Order.payment_status == payment_status.strip().lower())
    if search and search.strip():
        term = f"%{search.strip().lower()}%"
        filters.append(
            or_(
                func.lower(Order.order_number).like(term),
                func.lower(User.email).like(term),
                func.lower(User.name).like(term),
                func.lower(func.coalesce(Order.razorpay_payment_id, "")).like(term),
            )
        )

    total = int(
        db.scalar(
            select(func.count(Order.id)).join(User, User.id == Order.user_id).where(*filters)
        )
        or 0
    )

    stmt = (
        select(Order)
        .join(User, User.id == Order.user_id)
        .options(
            joinedload(Order.user),
            joinedload(Order.items),
            joinedload(Order.payments),
            joinedload(Order.status_history),
        )
        .where(*filters)
        .order_by(Order.created_at.desc(), Order.id.desc())
        .limit(limit)
        .offset(offset)
    )
    items = list(db.scalars(stmt).unique().all())
    return PaginatedResponse[OrderDetailResponse](
        items=[OrderDetailResponse.model_validate(serialize_order_detail(o)) for o in items],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{order_id}", response_model=OrderDetailResponse)
def admin_get_order(order_id: int, db: Session = Depends(get_db)):
    order = load_order_full(db, order_id)
    if order is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")
    return OrderDetailResponse.model_validate(serialize_order_detail(order))


@router.patch("/{order_id}/status", response_model=OrderDetailResponse)
def admin_update_order_status(
    order_id: int,
    payload: AdminOrderStatusUpdateRequest,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    order = load_order_full(db, order_id)
    if order is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")

    old_status = order.status
    new_status = payload.status
    order.status = new_status

    restored = False
    if new_status in {"cancelled", "returned"}:
        if new_status == "cancelled" and not order.cancelled_at:
            order.cancelled_at = datetime.datetime.now(datetime.timezone.utc)
            order.cancel_reason = payload.note or "Cancelled by administrator."
        restored = restore_order_inventory(db, order)

    record_status_history(
        db,
        order_id=order.id,
        from_status=old_status,
        to_status=new_status,
        changed_by_user_id=admin_user.id,
        note=payload.note
        or f"Status updated from {old_status} to {new_status} by admin (inventory_restored={restored}).",
    )

    event_map = {
        "confirmed": ("order_confirmed", f"Order Confirmed — {order.order_number}"),
        "shipped": ("order_shipped", f"Order Shipped — {order.order_number}"),
        "out_for_delivery": ("order_out_for_delivery", f"Out for Delivery — {order.order_number}"),
        "delivered": ("order_delivered", f"Order Delivered — {order.order_number}"),
        "cancelled": ("order_cancelled", f"Order Cancelled — {order.order_number}"),
        "returned": ("order_returned", f"Return Processed — {order.order_number}"),
    }
    if new_status in event_map:
        evt_type, subject = event_map[new_status]
        create_order_notification(
            db,
            user_id=order.user_id,
            order_id=order.id,
            recipient_email=order.user.email if order.user else None,
            event_type=evt_type,
            subject=subject,
            message=f"Order {order.order_number} status is now '{new_status.replace('_', ' ')}'."
            + (f" Note: {payload.note}" if payload.note else ""),
        )

    db.commit()
    return OrderDetailResponse.model_validate(serialize_order_detail(load_order_full(db, order.id)))


@router.post("/{order_id}/cancel", response_model=OrderDetailResponse)
def admin_cancel_order(
    order_id: int,
    payload: OrderCancelRequest,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    order = load_order_full(db, order_id)
    if order is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")
    if order.status not in ADMIN_CANCELLABLE_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Order with status '{order.status}' cannot be cancelled.",
        )

    old_status = order.status
    order.status = "cancelled"
    order.cancelled_at = datetime.datetime.now(datetime.timezone.utc)
    order.cancel_reason = (payload.reason or "Cancelled by administrator.").strip()
    restored = restore_order_inventory(db, order)
    record_status_history(
        db,
        order_id=order.id,
        from_status=old_status,
        to_status="cancelled",
        changed_by_user_id=admin_user.id,
        note=f"{order.cancel_reason} (inventory_restored={restored})",
    )
    create_order_notification(
        db,
        user_id=order.user_id,
        order_id=order.id,
        recipient_email=order.user.email if order.user else None,
        event_type="order_cancelled",
        subject=f"Order Cancelled — {order.order_number}",
        message=f"Your order {order.order_number} was cancelled by the store team.",
    )
    db.commit()
    return OrderDetailResponse.model_validate(serialize_order_detail(load_order_full(db, order.id)))
