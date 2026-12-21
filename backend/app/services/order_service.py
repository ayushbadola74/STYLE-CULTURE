"""Shared commerce business logic: pricing, order snapshots, transactional stock locking/restore."""

from __future__ import annotations

import datetime
import secrets
from decimal import Decimal, ROUND_HALF_UP
from typing import Dict, List, Optional, Tuple

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.models.catalog import Inventory, Product
from app.models.commerce import Address, Cart, CartItem, OrderStatusHistory
from app.models.marketplace import ProductVariant
from app.models.order import Order, OrderItem
from app.models.user import User
from app.schemas.commerce import CartItemResponse, CartSummaryResponse

FREE_SHIPPING_THRESHOLD = Decimal("1499.00")
STANDARD_SHIPPING_FEE = Decimal("99.00")
CUSTOMER_CANCELLABLE_STATUSES = {"pending", "confirmed", "processing"}
ADMIN_CANCELLABLE_STATUSES = {"pending", "confirmed", "processing", "packed"}


def round_inr(val: Decimal) -> Decimal:
    return Decimal(val).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def generate_order_number() -> str:
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%d")
    token = secrets.token_hex(3).upper()
    return f"SC-{stamp}-{token}"


def get_or_create_cart(db: Session, user_id: int) -> Cart:
    cart = db.scalar(select(Cart).where(Cart.user_id == user_id))
    if cart is None:
        cart = Cart(user_id=user_id)
        db.add(cart)
        db.flush()
    return cart


def resolve_product_pricing(
    product: Product, variant: Optional[ProductVariant]
) -> Tuple[Decimal, Decimal, Decimal, Optional[int], str]:
    """
    Calculate authoritative backend-side (unit_price, original_price, discount_pct, available_stock, sku).
    Note: Product.price in catalog is the selling price; discount_percentage represents the discount off MRP.
    """
    source_price = Decimal(variant.price if variant is not None else product.price)
    discount_pct = Decimal(
        variant.discount_percentage if variant is not None else product.discount_percentage or Decimal("0.00")
    )
    selling_price = round_inr(source_price)
    if discount_pct > 0 and discount_pct < 100:
        original_price = round_inr(selling_price / (Decimal("1.00") - discount_pct / Decimal("100.00")))
    else:
        original_price = selling_price

    if variant is not None:
        available_stock: Optional[int] = int(variant.stock_quantity)
        sku = variant.sku
    elif product.inventory_items:
        available_stock = sum(int(i.quantity_available) for i in product.inventory_items)
        sku = product.sku
    else:
        available_stock = None
        sku = product.sku

    return selling_price, original_price, discount_pct, available_stock, sku


def primary_image_url(product: Product) -> Optional[str]:
    imgs = sorted(product.images or [], key=lambda im: im.sort_order)
    if not imgs:
        return None
    primary = next((im for im in imgs if im.is_primary), imgs[0])
    return primary.image_url


def build_cart_summary(db: Session, user_id: int) -> CartSummaryResponse:
    cart = db.scalar(
        select(Cart)
        .options(
            joinedload(Cart.items).joinedload(CartItem.product).joinedload(Product.images),
            joinedload(Cart.items).joinedload(CartItem.product).joinedload(Product.inventory_items),
            joinedload(Cart.items).joinedload(CartItem.variant),
        )
        .where(Cart.user_id == user_id)
    )
    if cart is None or not cart.items:
        return CartSummaryResponse(free_shipping_threshold=FREE_SHIPPING_THRESHOLD)

    items_out: List[CartItemResponse] = []
    subtotal = Decimal("0.00")
    mrp_total = Decimal("0.00")
    item_count = 0

    for ci in cart.items:
        product = ci.product
        variant = ci.variant
        if product is None:
            continue

        unit_price, orig_price, disc_pct, stock, sku = resolve_product_pricing(product, variant)
        line_total = round_inr(unit_price * ci.quantity)
        line_mrp = round_inr(orig_price * ci.quantity)

        is_avail = True
        avail_msg = None
        if not product.is_active or (variant is not None and not variant.is_active):
            is_avail = False
            avail_msg = "This item is currently unavailable."
        elif stock is not None and stock <= 0:
            is_avail = False
            avail_msg = "Out of stock."
        elif stock is not None and ci.quantity > stock:
            is_avail = False
            avail_msg = f"Only {stock} left in stock."

        if is_avail:
            subtotal += line_total
            mrp_total += line_mrp
        item_count += ci.quantity

        items_out.append(
            CartItemResponse(
                id=ci.id,
                product_id=product.id,
                variant_id=variant.id if variant else None,
                sku=sku,
                name=product.name,
                brand=product.brand,
                image=primary_image_url(product),
                size=ci.size or (variant.size if variant else None),
                color=ci.color or (variant.color if variant else product.color),
                quantity=ci.quantity,
                unit_price=unit_price,
                original_unit_price=orig_price,
                discount_percentage=disc_pct,
                line_total=line_total,
                available_stock=stock,
                is_available=is_avail,
                availability_message=avail_msg,
            )
        )

    discount_amount = max(Decimal("0.00"), round_inr(mrp_total - subtotal))
    shipping = (
        Decimal("0.00")
        if subtotal == Decimal("0.00") or subtotal >= FREE_SHIPPING_THRESHOLD
        else STANDARD_SHIPPING_FEE
    )
    total_amount = round_inr(subtotal + shipping)

    return CartSummaryResponse(
        items=items_out,
        item_count=item_count,
        subtotal=round_inr(subtotal),
        discount_amount=discount_amount,
        shipping_charge=shipping,
        total_amount=total_amount,
        free_shipping_threshold=FREE_SHIPPING_THRESHOLD,
        currency="INR",
    )


def format_address_text(addr: Address) -> str:
    parts = [addr.full_name, addr.address_line]
    if addr.landmark:
        parts.append(f"Near {addr.landmark}")
    parts.append(f"{addr.city}, {addr.state} - {addr.pincode}")
    parts.append(f"Phone: {addr.phone}")
    return ", ".join(parts)


def address_snapshot_dict(addr: Address) -> Dict[str, object]:
    return {
        "full_name": addr.full_name,
        "phone": addr.phone,
        "address_line": addr.address_line,
        "landmark": addr.landmark,
        "city": addr.city,
        "state": addr.state,
        "pincode": addr.pincode,
        "address_type": addr.address_type,
    }


def _lock_clause(stmt, db: Session):
    """Apply SELECT ... FOR UPDATE on PostgreSQL; keep safe compatibility on SQLite."""
    dialect = db.get_bind().dialect.name if db.get_bind() is not None else ""
    if dialect == "postgresql":
        return stmt.with_for_update()
    return stmt


def deduct_order_inventory(db: Session, cart_items: List[CartItem]) -> None:
    """
    Atomically verify and deduct inventory inside the active checkout transaction.
    Raises HTTP 409 on insufficient stock to prevent overselling.
    """
    # Lock in deterministic order to avoid deadlocks under concurrent checkouts
    for ci in sorted(cart_items, key=lambda x: (x.product_id, x.variant_id or 0)):
        if ci.variant_id is not None:
            variant = db.scalar(
                _lock_clause(select(ProductVariant).where(ProductVariant.id == ci.variant_id), db)
            )
            if variant is None or not variant.is_active:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Selected product variant is no longer available.",
                )
            if variant.stock_quantity < ci.quantity:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"Insufficient stock for SKU {variant.sku}. Available: {variant.stock_quantity}.",
                )
            variant.stock_quantity -= ci.quantity

            # Keep linked hub inventory row in sync if present
            linked_inv = db.scalar(
                _lock_clause(
                    select(Inventory)
                    .where(Inventory.variant_id == variant.id)
                    .order_by(Inventory.quantity_available.desc()),
                    db,
                )
            )
            if linked_inv is not None and linked_inv.quantity_available >= ci.quantity:
                linked_inv.quantity_available -= ci.quantity
        else:
            size_val = (ci.size or "").strip().lower()
            inv_stmt = select(Inventory).where(Inventory.product_id == ci.product_id)
            if size_val:
                inv_stmt = inv_stmt.where(func.lower(Inventory.size) == size_val)
            inv_rows = list(db.scalars(_lock_clause(inv_stmt.order_by(Inventory.quantity_available.desc()), db)).all())
            if inv_rows:
                total_avail = sum(int(r.quantity_available) for r in inv_rows)
                if total_avail < ci.quantity:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail=f"Insufficient stock for product ID {ci.product_id}. Available: {total_avail}.",
                    )
                remaining = ci.quantity
                for r in inv_rows:
                    if remaining <= 0:
                        break
                    take = min(int(r.quantity_available), remaining)
                    r.quantity_available -= take
                    remaining -= take


def restore_order_inventory(db: Session, order: Order) -> bool:
    """
    Idempotently restore inventory when an eligible order is cancelled or payment fails.
    Returns True if inventory was restored during this call.
    """
    if not order.inventory_deducted or order.inventory_restored:
        return False

    for oi in sorted(order.items, key=lambda x: (x.product_id, x.variant_id or 0)):
        if oi.variant_id is not None:
            variant = db.scalar(
                _lock_clause(select(ProductVariant).where(ProductVariant.id == oi.variant_id), db)
            )
            if variant is not None:
                variant.stock_quantity += oi.quantity
                linked_inv = db.scalar(
                    _lock_clause(select(Inventory).where(Inventory.variant_id == variant.id), db)
                )
                if linked_inv is not None:
                    linked_inv.quantity_available += oi.quantity
        else:
            size_val = (oi.size or "").strip().lower()
            inv_stmt = select(Inventory).where(Inventory.product_id == oi.product_id)
            if size_val:
                inv_stmt = inv_stmt.where(func.lower(Inventory.size) == size_val)
            inv_row = db.scalar(_lock_clause(inv_stmt.order_by(Inventory.id.asc()), db))
            if inv_row is not None:
                inv_row.quantity_available += oi.quantity

    order.inventory_restored = True
    return True


def record_status_history(
    db: Session,
    *,
    order_id: int,
    from_status: Optional[str],
    to_status: str,
    changed_by_user_id: Optional[int],
    note: Optional[str] = None,
) -> None:
    db.add(
        OrderStatusHistory(
            order_id=order_id,
            from_status=from_status,
            to_status=to_status,
            changed_by_user_id=changed_by_user_id,
            note=note,
        )
    )


def get_user_record_by_sub(db: Session, supabase_user_id: str, email: Optional[str] = None) -> User:
    user = db.scalar(select(User).where(User.supabase_user_id == supabase_user_id))
    if user is None and email:
        user = db.scalar(select(User).where(func.lower(User.email) == email.strip().lower()))
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User profile not found. Call GET /api/users/me first to initialize your profile.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account is inactive.",
        )
    return user


def serialize_order_detail(order: Order) -> Dict[str, object]:
    return {
        "id": order.id,
        "order_number": order.order_number,
        "user_id": order.user_id,
        "customer_email": order.user.email if order.user else None,
        "customer_name": order.user.name if order.user else None,
        "status": order.status,
        "payment_status": order.payment_status,
        "payment_method": order.payment_method,
        "razorpay_order_id": order.razorpay_order_id,
        "razorpay_payment_id": order.razorpay_payment_id,
        "currency": order.currency,
        "subtotal": order.subtotal,
        "discount_amount": order.discount_amount,
        "shipping_charge": order.shipping_charge,
        "total_amount": order.total_amount,
        "shipping_address": order.shipping_address,
        "shipping_address_snapshot": order.shipping_address_snapshot,
        "notes": order.notes,
        "inventory_deducted": order.inventory_deducted,
        "inventory_restored": order.inventory_restored,
        "cancelled_at": order.cancelled_at,
        "cancel_reason": order.cancel_reason,
        "return_requested_at": order.return_requested_at,
        "return_reason": order.return_reason,
        "items": order.items,
        "payments": order.payments,
        "status_history": order.status_history,
        "created_at": order.created_at,
        "updated_at": order.updated_at,
    }


def load_order_full(db: Session, order_id: int) -> Optional[Order]:
    return (
        db.scalars(
            select(Order)
            .options(
                joinedload(Order.user),
                joinedload(Order.items),
                joinedload(Order.payments),
                joinedload(Order.status_history),
            )
            .where(Order.id == order_id)
        )
        .unique()
        .first()
    )
