"""Authenticated customer e-commerce routes: Cart, Wishlist, Addresses, Checkout, Orders, Payments, Notifications."""

from __future__ import annotations

import datetime
import hmac
import json
import logging
from decimal import Decimal
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.core.auth import AuthenticatedUser, get_current_user
from app.core.config import get_settings
from app.core.rate_limit import rate_limit
from app.db.session import get_db
from app.models.catalog import Product
from app.models.commerce import (
    Address,
    Cart,
    CartItem,
    Notification,
    Payment,
    WebhookEvent,
    WishlistItem,
)
from app.models.marketplace import ProductVariant
from app.models.order import Order, OrderItem
from app.schemas.commerce import (
    AddressCreate,
    AddressResponse,
    AddressUpdate,
    CartItemAddRequest,
    CartItemUpdateRequest,
    CartMergeRequest,
    CartSummaryResponse,
    CheckoutOrderRequest,
    CheckoutOrderResponse,
    NotificationResponse,
    OrderCancelRequest,
    OrderDetailResponse,
    OrderReturnRequest,
    PaymentFailureRequest,
    PaymentVerifyRequest,
    RazorpayOrderPayload,
    WishlistAddRequest,
    WishlistItemResponse,
)
from app.services.notifications import (
    build_order_email_context,
    create_order_notification,
    retry_pending_notifications,
)
from app.services.order_service import (
    CUSTOMER_CANCELLABLE_STATUSES,
    FREE_SHIPPING_THRESHOLD,
    STANDARD_SHIPPING_FEE,
    address_snapshot_dict,
    build_cart_summary,
    deduct_order_inventory,
    format_address_text,
    generate_order_number,
    get_or_create_cart,
    get_user_record_by_sub,
    load_order_full,
    primary_image_url,
    record_status_history,
    resolve_product_pricing,
    restore_order_inventory,
    round_inr,
    serialize_order_detail,
)
from app.services.razorpay_service import (
    RazorpayError,
    create_razorpay_order,
    fetch_razorpay_payment,
    to_paise,
    verify_payment_signature,
    verify_webhook_signature,
)

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["E-Commerce"])


def _resolve_db_user(
    auth_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_user_record_by_sub(db, auth_user.supabase_user_id, auth_user.email)


def _validate_product_and_variant(
    db: Session, product_id: int, variant_id: Optional[int], size: Optional[str], color: Optional[str]
):
    product = db.scalars(
        select(Product)
        .options(joinedload(Product.images), joinedload(Product.inventory_items))
        .where(Product.id == product_id)
    ).unique().first()
    if product is None or not product.is_active:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Product not found or currently unavailable.",
        )

    variant: Optional[ProductVariant] = None
    if variant_id is not None:
        variant = db.scalar(select(ProductVariant).where(ProductVariant.id == variant_id))
        if variant is None or not variant.is_active:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Selected product variant is unavailable.",
            )
        if variant.product_id != product.id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Selected variant does not belong to this product.",
            )

    norm_size = (size.strip() if size else None) or (variant.size if variant else None)
    norm_color = (color.strip() if color else None) or (variant.color if variant else product.color)
    return product, variant, norm_size, norm_color


# ---------------------------------------------------------------------------
# SHOPPING CART
# ---------------------------------------------------------------------------


@router.get("/cart", response_model=CartSummaryResponse)
def get_cart(user=Depends(_resolve_db_user), db: Session = Depends(get_db)) -> CartSummaryResponse:
    return build_cart_summary(db, user.id)


@router.post("/cart/items", response_model=CartSummaryResponse, status_code=status.HTTP_201_CREATED)
def add_cart_item(
    payload: CartItemAddRequest,
    user=Depends(_resolve_db_user),
    db: Session = Depends(get_db),
) -> CartSummaryResponse:
    product, variant, norm_size, norm_color = _validate_product_and_variant(
        db, payload.product_id, payload.variant_id, payload.size, payload.color
    )
    _, _, _, available_stock, sku = resolve_product_pricing(product, variant)

    cart = get_or_create_cart(db, user.id)
    existing = db.scalar(
        select(CartItem).where(
            CartItem.cart_id == cart.id,
            CartItem.product_id == product.id,
            CartItem.variant_id.is_(None) if variant is None else CartItem.variant_id == variant.id,
            func.coalesce(func.lower(CartItem.size), "") == (norm_size or "").lower(),
            func.coalesce(func.lower(CartItem.color), "") == (norm_color or "").lower(),
        )
    )
    target_qty = payload.quantity + (existing.quantity if existing is not None else 0)
    if target_qty > 20:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Maximum 20 units per item allowed in cart.",
        )
    if available_stock is not None and available_stock <= 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"{product.name} ({sku}) is currently out of stock.",
        )
    if available_stock is not None and target_qty > available_stock:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Only {available_stock} unit(s) available for {product.name} ({sku}).",
        )

    if existing is not None:
        existing.quantity = target_qty
    else:
        db.add(
            CartItem(
                cart_id=cart.id,
                product_id=product.id,
                variant_id=variant.id if variant else None,
                size=norm_size,
                color=norm_color,
                quantity=payload.quantity,
            )
        )
    db.commit()
    return build_cart_summary(db, user.id)


@router.put("/cart/items/{item_id}", response_model=CartSummaryResponse)
def update_cart_item(
    item_id: int,
    payload: CartItemUpdateRequest,
    user=Depends(_resolve_db_user),
    db: Session = Depends(get_db),
) -> CartSummaryResponse:
    cart = get_or_create_cart(db, user.id)
    ci = db.scalars(
        select(CartItem)
        .options(joinedload(CartItem.product).joinedload(Product.inventory_items), joinedload(CartItem.variant))
        .where(CartItem.id == item_id, CartItem.cart_id == cart.id)
    ).unique().first()
    if ci is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cart item not found.")

    _, _, _, available_stock, sku = resolve_product_pricing(ci.product, ci.variant)
    if available_stock is not None and payload.quantity > available_stock:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Only {available_stock} unit(s) available for {ci.product.name} ({sku}).",
        )
    ci.quantity = payload.quantity
    db.commit()
    return build_cart_summary(db, user.id)


@router.delete("/cart/items/{item_id}", response_model=CartSummaryResponse)
def remove_cart_item(
    item_id: int, user=Depends(_resolve_db_user), db: Session = Depends(get_db)
) -> CartSummaryResponse:
    cart = get_or_create_cart(db, user.id)
    ci = db.scalar(select(CartItem).where(CartItem.id == item_id, CartItem.cart_id == cart.id))
    if ci is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Cart item not found.")
    db.delete(ci)
    db.commit()
    return build_cart_summary(db, user.id)


@router.delete("/cart", response_model=CartSummaryResponse)
def clear_cart(user=Depends(_resolve_db_user), db: Session = Depends(get_db)) -> CartSummaryResponse:
    cart = db.scalar(select(Cart).where(Cart.user_id == user.id))
    if cart is not None:
        for ci in list(cart.items):
            db.delete(ci)
        db.commit()
    return build_cart_summary(db, user.id)


@router.post("/cart/merge", response_model=CartSummaryResponse)
def merge_guest_cart(
    payload: CartMergeRequest, user=Depends(_resolve_db_user), db: Session = Depends(get_db)
) -> CartSummaryResponse:
    """Safely merge guest localStorage cart items into the authenticated user's DB cart."""
    cart = get_or_create_cart(db, user.id)
    for req in payload.items:
        try:
            product, variant, norm_size, norm_color = _validate_product_and_variant(
                db, req.product_id, req.variant_id, req.size, req.color
            )
            _, _, _, stock, _ = resolve_product_pricing(product, variant)
            if stock is not None and stock <= 0:
                continue
            existing = db.scalar(
                select(CartItem).where(
                    CartItem.cart_id == cart.id,
                    CartItem.product_id == product.id,
                    CartItem.variant_id.is_(None) if variant is None else CartItem.variant_id == variant.id,
                    func.coalesce(func.lower(CartItem.size), "") == (norm_size or "").lower(),
                    func.coalesce(func.lower(CartItem.color), "") == (norm_color or "").lower(),
                )
            )
            if existing is not None:
                next_qty = min(20, max(existing.quantity, req.quantity))
                if stock is not None:
                    next_qty = min(next_qty, stock)
                existing.quantity = max(1, next_qty)
            else:
                add_qty = min(20, req.quantity)
                if stock is not None:
                    add_qty = min(add_qty, stock)
                if add_qty >= 1:
                    db.add(
                        CartItem(
                            cart_id=cart.id,
                            product_id=product.id,
                            variant_id=variant.id if variant else None,
                            size=norm_size,
                            color=norm_color,
                            quantity=add_qty,
                        )
                    )
        except HTTPException:
            continue
    db.commit()
    return build_cart_summary(db, user.id)


# ---------------------------------------------------------------------------
# WISHLIST
# ---------------------------------------------------------------------------


def _serialize_wishlist_item(wl: WishlistItem) -> WishlistItemResponse:
    product = wl.product
    variant = wl.variant
    unit_price, _, disc_pct, _, sku = resolve_product_pricing(product, variant)
    return WishlistItemResponse(
        id=wl.id,
        product_id=product.id,
        variant_id=variant.id if variant else None,
        sku=sku,
        name=product.name,
        brand=product.brand,
        category=product.category.name if product.category else "Uncategorized",
        price=unit_price,
        discount_percentage=disc_pct,
        image=primary_image_url(product),
        size=wl.size or (variant.size if variant else None),
        color=wl.color or (variant.color if variant else product.color),
        rating=product.rating,
        is_demo=bool(product.is_demo),
        is_active=bool(product.is_active),
        created_at=wl.created_at,
    )


@router.get("/wishlist", response_model=List[WishlistItemResponse])
def list_wishlist(user=Depends(_resolve_db_user), db: Session = Depends(get_db)):
    rows = list(
        db.scalars(
            select(WishlistItem)
            .options(
                joinedload(WishlistItem.product).joinedload(Product.images),
                joinedload(WishlistItem.product).joinedload(Product.category),
                joinedload(WishlistItem.product).joinedload(Product.inventory_items),
                joinedload(WishlistItem.variant),
            )
            .where(WishlistItem.user_id == user.id)
            .order_by(WishlistItem.created_at.desc())
        )
        .unique()
        .all()
    )
    return [_serialize_wishlist_item(r) for r in rows if r.product is not None]


@router.post("/wishlist", response_model=WishlistItemResponse, status_code=status.HTTP_201_CREATED)
def add_to_wishlist(
    payload: WishlistAddRequest,
    user=Depends(_resolve_db_user),
    db: Session = Depends(get_db),
):
    product, variant, norm_size, norm_color = _validate_product_and_variant(
        db, payload.product_id, payload.variant_id, payload.size, payload.color
    )
    existing = db.scalar(
        select(WishlistItem).where(
            WishlistItem.user_id == user.id,
            WishlistItem.product_id == product.id,
            WishlistItem.variant_id.is_(None)
            if variant is None
            else WishlistItem.variant_id == variant.id,
        )
    )
    if existing is None:
        existing = WishlistItem(
            user_id=user.id,
            product_id=product.id,
            variant_id=variant.id if variant else None,
            size=norm_size,
            color=norm_color,
        )
        db.add(existing)
        db.commit()
    wl = db.scalars(
        select(WishlistItem)
        .options(
            joinedload(WishlistItem.product).joinedload(Product.images),
            joinedload(WishlistItem.product).joinedload(Product.category),
            joinedload(WishlistItem.product).joinedload(Product.inventory_items),
            joinedload(WishlistItem.variant),
        )
        .where(WishlistItem.id == existing.id)
    ).unique().first()
    return _serialize_wishlist_item(wl)


@router.delete("/wishlist/{item_id}")
def remove_from_wishlist(
    item_id: int, user=Depends(_resolve_db_user), db: Session = Depends(get_db)
):
    wl = db.scalar(
        select(WishlistItem).where(WishlistItem.id == item_id, WishlistItem.user_id == user.id)
    )
    if wl is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Wishlist item not found.")
    db.delete(wl)
    db.commit()
    return {"deleted": True, "id": item_id}


@router.post("/wishlist/{item_id}/move-to-cart", response_model=CartSummaryResponse)
def move_wishlist_to_cart(
    item_id: int, user=Depends(_resolve_db_user), db: Session = Depends(get_db)
) -> CartSummaryResponse:
    wl = db.scalar(
        select(WishlistItem).where(WishlistItem.id == item_id, WishlistItem.user_id == user.id)
    )
    if wl is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Wishlist item not found.")

    product, variant, norm_size, norm_color = _validate_product_and_variant(
        db, wl.product_id, wl.variant_id, wl.size, wl.color
    )
    _, _, _, available_stock, sku = resolve_product_pricing(product, variant)
    if available_stock is not None and available_stock <= 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"{product.name} ({sku}) is currently out of stock.",
        )

    cart = get_or_create_cart(db, user.id)
    existing = db.scalar(
        select(CartItem).where(
            CartItem.cart_id == cart.id,
            CartItem.product_id == product.id,
            CartItem.variant_id.is_(None) if variant is None else CartItem.variant_id == variant.id,
            func.coalesce(func.lower(CartItem.size), "") == (norm_size or "").lower(),
            func.coalesce(func.lower(CartItem.color), "") == (norm_color or "").lower(),
        )
    )
    next_qty = (existing.quantity if existing else 0) + 1
    if available_stock is not None and next_qty > available_stock:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Only {available_stock} unit(s) available for {product.name} ({sku}).",
        )
    if existing is not None:
        existing.quantity = next_qty
    else:
        db.add(
            CartItem(
                cart_id=cart.id,
                product_id=product.id,
                variant_id=variant.id if variant else None,
                size=norm_size,
                color=norm_color,
                quantity=1,
            )
        )
    db.delete(wl)
    db.commit()
    return build_cart_summary(db, user.id)


# ---------------------------------------------------------------------------
# CUSTOMER ADDRESSES
# ---------------------------------------------------------------------------


@router.get("/addresses", response_model=List[AddressResponse])
def list_addresses(user=Depends(_resolve_db_user), db: Session = Depends(get_db)):
    return list(
        db.scalars(
            select(Address)
            .where(Address.user_id == user.id)
            .order_by(Address.is_default.desc(), Address.created_at.desc())
        ).all()
    )


@router.post("/addresses", response_model=AddressResponse, status_code=status.HTTP_201_CREATED)
def create_address(
    payload: AddressCreate, user=Depends(_resolve_db_user), db: Session = Depends(get_db)
):
    existing_count = int(
        db.scalar(select(func.count(Address.id)).where(Address.user_id == user.id)) or 0
    )
    make_default = payload.is_default or existing_count == 0
    if make_default:
        for row in db.scalars(select(Address).where(Address.user_id == user.id, Address.is_default.is_(True))).all():
            row.is_default = False

    addr = Address(user_id=user.id, **payload.model_dump(exclude={"is_default"}), is_default=make_default)
    db.add(addr)
    db.commit()
    db.refresh(addr)
    return addr


@router.put("/addresses/{address_id}", response_model=AddressResponse)
def update_address(
    address_id: int,
    payload: AddressUpdate,
    user=Depends(_resolve_db_user),
    db: Session = Depends(get_db),
):
    addr = db.scalar(select(Address).where(Address.id == address_id, Address.user_id == user.id))
    if addr is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Address not found.")

    updates = payload.model_dump(exclude_unset=True)
    if updates.get("is_default") is True:
        for row in db.scalars(
            select(Address).where(
                Address.user_id == user.id, Address.id != address_id, Address.is_default.is_(True)
            )
        ).all():
            row.is_default = False
    for field, val in updates.items():
        setattr(addr, field, val)
    db.commit()
    db.refresh(addr)
    return addr


@router.patch("/addresses/{address_id}/default", response_model=AddressResponse)
def set_default_address(
    address_id: int, user=Depends(_resolve_db_user), db: Session = Depends(get_db)
):
    addr = db.scalar(select(Address).where(Address.id == address_id, Address.user_id == user.id))
    if addr is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Address not found.")
    for row in db.scalars(select(Address).where(Address.user_id == user.id)).all():
        row.is_default = row.id == address_id
    db.commit()
    db.refresh(addr)
    return addr


@router.delete("/addresses/{address_id}")
def delete_address(
    address_id: int, user=Depends(_resolve_db_user), db: Session = Depends(get_db)
):
    addr = db.scalar(select(Address).where(Address.id == address_id, Address.user_id == user.id))
    if addr is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Address not found.")
    was_default = addr.is_default
    db.delete(addr)
    db.flush()
    if was_default:
        next_addr = db.scalar(
            select(Address).where(Address.user_id == user.id).order_by(Address.created_at.desc())
        )
        if next_addr is not None:
            next_addr.is_default = True
    db.commit()
    return {"deleted": True, "id": address_id}


# ---------------------------------------------------------------------------
# CHECKOUT, ORDERS & RAZORPAY PAYMENTS
# ---------------------------------------------------------------------------


@router.get("/payments/config")
def get_payment_config():
    """Return non-secret payment gateway readiness (never exposes key secret)."""
    settings = get_settings()
    return {
        "provider": "razorpay",
        "configured": settings.is_razorpay_configured,
        "mode": settings.razorpay_mode,
        "key_id": settings.razorpay_key_id if settings.is_razorpay_configured else None,
        "email_notifications_configured": settings.is_smtp_configured,
    }


@router.post(
    "/checkout/orders",
    response_model=CheckoutOrderResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit("checkout", max_requests=15, window_seconds=60))],
)
def create_checkout_order(
    payload: CheckoutOrderRequest,
    user=Depends(_resolve_db_user),
    db: Session = Depends(get_db),
):
    """
    Create an order strictly from the authenticated user's DB cart.
    All prices, discounts, shipping, and totals are recalculated server-side.
    Inventory is locked and deducted atomically in the same database transaction.
    """
    settings = get_settings()

    # Idempotency check (prevents duplicate orders on double-clicks/retries)
    if payload.idempotency_key:
        existing_order = db.scalar(
            select(Order).where(
                Order.idempotency_key == payload.idempotency_key.strip(),
                Order.user_id == user.id,
            )
        )
        if existing_order is not None:
            full = load_order_full(db, existing_order.id)
            return CheckoutOrderResponse(
                order=OrderDetailResponse.model_validate(serialize_order_detail(full)),
                razorpay=RazorpayOrderPayload(
                    configured=settings.is_razorpay_configured,
                    mode=settings.razorpay_mode,
                    key_id=settings.razorpay_key_id if settings.is_razorpay_configured else None,
                    razorpay_order_id=full.razorpay_order_id,
                    amount_paise=to_paise(full.total_amount),
                    currency=full.currency,
                    message=None
                    if settings.is_razorpay_configured
                    else "Razorpay TEST credentials are not configured on the server yet.",
                ),
            )

    address = db.scalar(
        select(Address).where(Address.id == payload.address_id, Address.user_id == user.id)
    )
    if address is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Selected delivery address not found."
        )

    cart = db.scalar(
        select(Cart)
        .options(
            joinedload(Cart.items).joinedload(CartItem.product).joinedload(Product.images),
            joinedload(Cart.items).joinedload(CartItem.product).joinedload(Product.inventory_items),
            joinedload(Cart.items).joinedload(CartItem.variant),
        )
        .where(Cart.user_id == user.id)
    )
    if cart is None or not cart.items:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Your shopping cart is empty."
        )

    # Validate availability & recalculate authoritative totals server-side
    subtotal = Decimal("0.00")
    mrp_total = Decimal("0.00")
    order_items_to_create: List[OrderItem] = []

    for ci in cart.items:
        product = ci.product
        variant = ci.variant
        if product is None or not product.is_active:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="One or more products in your cart are no longer available.",
            )
        if variant is not None and not variant.is_active:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Selected variant for {product.name} is no longer available.",
            )
        unit_price, orig_price, disc_pct, _, sku = resolve_product_pricing(product, variant)
        line_total = round_inr(unit_price * ci.quantity)
        subtotal += line_total
        mrp_total += round_inr(orig_price * ci.quantity)

        order_items_to_create.append(
            OrderItem(
                product_id=product.id,
                variant_id=variant.id if variant else None,
                product_name_snapshot=product.name,
                product_sku_snapshot=sku,
                product_brand_snapshot=product.brand,
                product_image_snapshot=primary_image_url(product),
                size=ci.size or (variant.size if variant else None),
                color=ci.color or (variant.color if variant else product.color),
                discount_percentage=disc_pct,
                quantity=ci.quantity,
                unit_price=unit_price,
                line_total=line_total,
            )
        )

    discount_amount = max(Decimal("0.00"), round_inr(mrp_total - subtotal))
    shipping_charge = (
        Decimal("0.00") if subtotal >= FREE_SHIPPING_THRESHOLD else STANDARD_SHIPPING_FEE
    )
    total_amount = round_inr(subtotal + shipping_charge)

    # Transactionally lock and deduct inventory (raises 409 on insufficient stock)
    deduct_order_inventory(db, list(cart.items))

    order = Order(
        order_number=generate_order_number(),
        user_id=user.id,
        status="pending",
        payment_status="pending",
        payment_method="razorpay",
        currency="INR",
        subtotal=round_inr(subtotal),
        discount_amount=discount_amount,
        shipping_charge=shipping_charge,
        total_amount=total_amount,
        shipping_address=format_address_text(address),
        shipping_address_snapshot=address_snapshot_dict(address),
        notes=payload.notes.strip() if payload.notes else None,
        idempotency_key=payload.idempotency_key.strip() if payload.idempotency_key else None,
        inventory_deducted=True,
        inventory_restored=False,
    )
    for oi in order_items_to_create:
        order.items.append(oi)

    db.add(order)
    db.flush()

    record_status_history(
        db,
        order_id=order.id,
        from_status=None,
        to_status="pending",
        changed_by_user_id=user.id,
        note="Order created awaiting Razorpay payment confirmation.",
    )

    razorpay_payload = RazorpayOrderPayload(
        configured=settings.is_razorpay_configured,
        mode=settings.razorpay_mode,
        key_id=settings.razorpay_key_id if settings.is_razorpay_configured else None,
        razorpay_order_id=None,
        amount_paise=to_paise(total_amount),
        currency="INR",
        message=None,
    )

    if settings.is_razorpay_configured:
        try:
            rp_order = create_razorpay_order(
                amount_inr=total_amount,
                receipt=order.order_number,
                notes={"order_number": order.order_number, "user_id": str(user.id)},
            )
            order.razorpay_order_id = rp_order["id"]
            razorpay_payload.razorpay_order_id = rp_order["id"]
            db.add(
                Payment(
                    order_id=order.id,
                    provider="razorpay",
                    razorpay_order_id=rp_order["id"],
                    amount=total_amount,
                    currency="INR",
                    status="created",
                )
            )
        except RazorpayError as exc:
            # Roll back order creation & inventory deduction so no orphan reserved order remains
            db.rollback()
            raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
    else:
        razorpay_payload.message = (
            "Razorpay TEST credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured on the server. "
            "Order is saved as pending payment; no payment has been processed."
        )

    create_order_notification(
        db,
        user_id=user.id,
        order_id=order.id,
        recipient_email=user.email,
        event_type="order_created",
        subject=f"STYLE CULTURE Order {order.order_number} Received",
        message=(
            f"Your order {order.order_number} totaling ₹{total_amount:,.2f} has been created "
            "and is awaiting payment confirmation."
        ),
        dedupe_key=f"order:{order.id}:order_created",
        context={
            "customer_name": user.name or "Valued Customer",
            "order_number": order.order_number,
            "order_status": order.status,
            "payment_status": order.payment_status,
            "total_amount": total_amount,
            "shipping_address": order.shipping_address,
            "items": [
                {
                    "name": oi.product_name_snapshot,
                    "size": oi.size,
                    "color": oi.color,
                    "quantity": oi.quantity,
                    "line_total": oi.line_total,
                }
                for oi in order.items
            ],
        },
    )

    # Clear cart atomically with order placement
    for ci in list(cart.items):
        db.delete(ci)

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Order conflict detected. Please retry.",
        ) from exc

    full_order = load_order_full(db, order.id)
    return CheckoutOrderResponse(
        order=OrderDetailResponse.model_validate(serialize_order_detail(full_order)),
        razorpay=razorpay_payload,
    )


@router.post(
    "/payments/verify",
    response_model=OrderDetailResponse,
    dependencies=[Depends(rate_limit("payment_verify", max_requests=20, window_seconds=60))],
)
def verify_razorpay_payment(
    payload: PaymentVerifyRequest,
    user=Depends(_resolve_db_user),
    db: Session = Depends(get_db),
):
    """Verify Razorpay Checkout HMAC-SHA256 signature server-side and mark order confirmed/paid."""
    order = load_order_full(db, payload.order_id)
    if order is None or order.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")

    if order.payment_status == "paid":
        # Idempotent replay protection
        return OrderDetailResponse.model_validate(serialize_order_detail(order))

    if not order.razorpay_order_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Order has no associated Razorpay order ID.",
        )

    if order.razorpay_order_id != payload.razorpay_order_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Razorpay order ID mismatch.",
        )

    settings = get_settings()
    if not settings.is_razorpay_configured:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Razorpay is not configured on the server.",
        )

    if not verify_payment_signature(
        razorpay_order_id=payload.razorpay_order_id,
        razorpay_payment_id=payload.razorpay_payment_id,
        razorpay_signature=payload.razorpay_signature,
    ):
        db.add(
            Payment(
                order_id=order.id,
                provider="razorpay",
                razorpay_order_id=payload.razorpay_order_id,
                razorpay_payment_id=None,
                razorpay_signature=None,
                amount=order.total_amount,
                currency=order.currency,
                status="failed",
                failure_reason="Invalid payment signature.",
            )
        )
        order.payment_status = "failed"
        create_order_notification(
            db,
            user_id=user.id,
            order_id=order.id,
            recipient_email=user.email,
            event_type="payment_failed",
            subject=f"Payment Verification Failed — {order.order_number}",
            message=f"Payment verification failed for order {order.order_number}. No charge was confirmed.",
            dedupe_key=f"order:{order.id}:payment_failed:{payload.razorpay_payment_id[:40]}",
            context=build_order_email_context(order),
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid payment signature. Order payment could not be verified.",
        )

    # Duplicate payment ID protection
    dup_pay = db.scalar(
        select(Payment).where(Payment.razorpay_payment_id == payload.razorpay_payment_id)
    )
    if dup_pay is not None and dup_pay.order_id != order.id:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This payment ID has already been applied to another order.",
        )

    # Authoritative server-side payment amount/currency/order verification via Razorpay API
    try:
        rp_payment = fetch_razorpay_payment(payload.razorpay_payment_id)
    except RazorpayError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    expected_paise = to_paise(order.total_amount)
    rp_amount = rp_payment.get("amount")
    rp_currency = str(rp_payment.get("currency") or "").upper()
    rp_order_ref = rp_payment.get("order_id")
    if (
        (rp_order_ref and rp_order_ref != order.razorpay_order_id)
        or (rp_currency and rp_currency != order.currency.upper())
        or (rp_amount is None or int(rp_amount) != expected_paise)
    ):
        db.add(
            Payment(
                order_id=order.id,
                provider="razorpay",
                razorpay_order_id=payload.razorpay_order_id,
                razorpay_payment_id=None,
                amount=order.total_amount,
                currency=order.currency,
                status="failed",
                failure_reason="Payment amount, currency, or order reference mismatch.",
            )
        )
        order.payment_status = "failed"
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Payment amount or order reference does not match the order total.",
        )

    old_status = order.status
    order.payment_status = "paid"
    order.razorpay_payment_id = payload.razorpay_payment_id
    if order.status == "pending":
        order.status = "confirmed"
        record_status_history(
            db,
            order_id=order.id,
            from_status=old_status,
            to_status="confirmed",
            changed_by_user_id=user.id,
            note="Payment signature and amount verified via Razorpay.",
        )

    existing_pay = db.scalar(
        select(Payment).where(
            Payment.order_id == order.id,
            Payment.razorpay_order_id == payload.razorpay_order_id,
            Payment.status == "created",
        )
    )
    if existing_pay is not None:
        existing_pay.razorpay_payment_id = payload.razorpay_payment_id
        existing_pay.razorpay_signature = payload.razorpay_signature
        existing_pay.status = "paid"
    elif dup_pay is None:
        db.add(
            Payment(
                order_id=order.id,
                provider="razorpay",
                razorpay_order_id=payload.razorpay_order_id,
                razorpay_payment_id=payload.razorpay_payment_id,
                razorpay_signature=payload.razorpay_signature,
                amount=order.total_amount,
                currency=order.currency,
                status="paid",
            )
        )

    create_order_notification(
        db,
        user_id=user.id,
        order_id=order.id,
        recipient_email=user.email,
        event_type="payment_succeeded",
        subject=f"Payment Confirmed — Order {order.order_number}",
        message=f"Thank you! Payment of ₹{order.total_amount:,.2f} for order {order.order_number} is confirmed.",
        dedupe_key=f"order:{order.id}:payment_succeeded",
        context=build_order_email_context(order),
    )
    db.commit()
    return OrderDetailResponse.model_validate(serialize_order_detail(load_order_full(db, order.id)))


@router.post("/payments/failure", response_model=OrderDetailResponse)
def report_payment_failure(
    payload: PaymentFailureRequest,
    user=Depends(_resolve_db_user),
    db: Session = Depends(get_db),
):
    order = load_order_full(db, payload.order_id)
    if order is None or order.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")
    if order.payment_status == "paid":
        return OrderDetailResponse.model_validate(serialize_order_detail(order))

    order.payment_status = "failed"
    old_status = order.status
    if order.status == "pending":
        order.status = "cancelled"
        order.cancelled_at = datetime.datetime.now(datetime.timezone.utc)
        order.cancel_reason = payload.reason or "Payment failed or cancelled by customer."
        restore_order_inventory(db, order)
        record_status_history(
            db,
            order_id=order.id,
            from_status=old_status,
            to_status="cancelled",
            changed_by_user_id=user.id,
            note="Payment failed; inventory restored automatically.",
        )

    db.add(
        Payment(
            order_id=order.id,
            provider="razorpay",
            razorpay_order_id=payload.razorpay_order_id or order.razorpay_order_id,
            amount=order.total_amount,
            currency=order.currency,
            status="failed",
            failure_reason=payload.reason or "Payment failed at checkout.",
        )
    )
    create_order_notification(
        db,
        user_id=user.id,
        order_id=order.id,
        recipient_email=user.email,
        event_type="payment_failed",
        subject=f"Payment Failed — Order {order.order_number}",
        message=(
            f"Payment for order {order.order_number} could not be completed. "
            "Reserved inventory has been restored."
        ),
        dedupe_key=f"order:{order.id}:payment_failed:checkout",
        context=build_order_email_context(order, note=payload.reason),
    )
    db.commit()
    return OrderDetailResponse.model_validate(serialize_order_detail(load_order_full(db, order.id)))


@router.post("/payments/webhook")
async def razorpay_webhook(request: Request, db: Session = Depends(get_db)):
    """Verified Razorpay webhook endpoint with strict HMAC-SHA256, audit table, & event-id idempotency."""
    settings = get_settings()
    if not settings.razorpay_webhook_secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Razorpay webhook secret is not configured.",
        )

    raw_body = await request.body()
    signature = request.headers.get("x-razorpay-signature", "")
    event_id = request.headers.get("x-razorpay-event-id", "").strip() or None

    if not verify_webhook_signature(raw_body=raw_body, received_signature=signature):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid webhook signature."
        )

    if event_id:
        seen_wh = db.scalar(select(WebhookEvent.id).where(WebhookEvent.event_id == event_id))
        seen_pay = db.scalar(select(Payment.id).where(Payment.webhook_event_id == event_id))
        if seen_wh is not None or seen_pay is not None:
            return {"status": "duplicate_ignored", "event_id": event_id}

    try:
        body = json.loads(raw_body.decode("utf-8"))
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid webhook JSON."
        ) from exc

    event_name = str(body.get("event") or "unknown")[:80]
    payment_entity = (
        body.get("payload", {}).get("payment", {}).get("entity", {}) or {}
    )
    rp_order_id = payment_entity.get("order_id")
    rp_payment_id = payment_entity.get("id")
    rp_amount = payment_entity.get("amount")
    rp_currency = str(payment_entity.get("currency") or "").upper() or None
    now = datetime.datetime.now(datetime.timezone.utc)

    wh_event = WebhookEvent(
        provider="razorpay",
        event_id=event_id,
        event_name=event_name,
        razorpay_order_id=rp_order_id,
        razorpay_payment_id=rp_payment_id,
        processing_status="received",
    )
    db.add(wh_event)

    if not rp_order_id:
        wh_event.processing_status = "ignored"
        wh_event.note = "Missing payment order_id in payload."
        wh_event.processed_at = now
        db.commit()
        return {"status": "ignored", "reason": "missing_order_id"}

    order = db.scalars(
        select(Order)
        .options(joinedload(Order.items), joinedload(Order.user))
        .where(Order.razorpay_order_id == rp_order_id)
    ).unique().first()
    if order is None:
        wh_event.processing_status = "ignored"
        wh_event.note = "No matching order found for razorpay_order_id."
        wh_event.processed_at = now
        db.commit()
        return {"status": "ignored", "reason": "order_not_found"}

    if event_name == "payment.captured":
        # Verify authoritative amount & currency before touching order state
        expected_paise = to_paise(order.total_amount)
        if (rp_amount is not None and int(rp_amount) != expected_paise) or (
            rp_currency and rp_currency != order.currency.upper()
        ):
            wh_event.processing_status = "amount_mismatch"
            wh_event.note = f"Expected {expected_paise} {order.currency}, got {rp_amount} {rp_currency or ''}."
            wh_event.processed_at = now
            db.commit()
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Webhook payment amount or currency mismatch.",
            )

        if order.payment_status == "paid":
            wh_event.processing_status = "duplicate_ignored"
            wh_event.note = "Order was already marked paid."
            wh_event.processed_at = now
            db.commit()
            return {"status": "duplicate_ignored", "order_number": order.order_number}

        # Duplicate payment ID protection across orders
        existing_pay = (
            db.scalar(select(Payment).where(Payment.razorpay_payment_id == rp_payment_id))
            if rp_payment_id
            else None
        )
        if existing_pay is not None and existing_pay.order_id != order.id:
            wh_event.processing_status = "ignored"
            wh_event.note = "Payment ID already mapped to a different order."
            wh_event.processed_at = now
            db.commit()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Payment ID already mapped to a different order.",
            )

        old_status = order.status
        order.payment_status = "paid"
        order.razorpay_payment_id = rp_payment_id or order.razorpay_payment_id

        # Out-of-order safety: never silently resurrect stock on a cancelled order
        late_capture = order.status == "cancelled"
        if order.status == "pending":
            order.status = "confirmed"
            record_status_history(
                db,
                order_id=order.id,
                from_status=old_status,
                to_status="confirmed",
                changed_by_user_id=None,
                note="Confirmed via verified Razorpay webhook (payment.captured).",
            )
            wh_event.processing_status = "processed"
        elif late_capture:
            record_status_history(
                db,
                order_id=order.id,
                from_status=old_status,
                to_status=old_status,
                changed_by_user_id=None,
                note="Late payment.captured received for cancelled order — manual refund/review required.",
            )
            wh_event.processing_status = "late_capture_review"
            wh_event.note = "Captured after order cancellation; inventory was not auto-deducted."
        else:
            wh_event.processing_status = "processed"

        if existing_pay is None:
            db.add(
                Payment(
                    order_id=order.id,
                    provider="razorpay",
                    razorpay_order_id=rp_order_id,
                    razorpay_payment_id=rp_payment_id,
                    webhook_event_id=event_id,
                    amount=order.total_amount,
                    currency=order.currency,
                    status="paid",
                )
            )
        else:
            existing_pay.status = "paid"
            if event_id and not existing_pay.webhook_event_id:
                existing_pay.webhook_event_id = event_id

        wh_event.processed_at = now
        create_order_notification(
            db,
            user_id=order.user_id,
            order_id=order.id,
            recipient_email=order.user.email if order.user else None,
            event_type="payment_succeeded",
            subject=f"Payment Confirmed — Order {order.order_number}",
            message=f"Payment captured for order {order.order_number}."
            + (" Our team is reviewing this late capture regarding your cancelled order." if late_capture else ""),
            dedupe_key=f"order:{order.id}:payment_succeeded",
            context=build_order_email_context(order),
        )
        db.commit()
        return {
            "status": wh_event.processing_status,
            "event": event_name,
            "order_number": order.order_number,
        }

    if event_name == "payment.failed":
        if order.payment_status == "paid":
            wh_event.processing_status = "ignored"
            wh_event.note = "Out-of-order payment.failed ignored because order is already paid."
            wh_event.processed_at = now
            db.commit()
            return {"status": "ignored", "reason": "already_paid"}

        old_status = order.status
        order.payment_status = "failed"
        fail_reason = payment_entity.get("error_description") or "Payment failed."
        if order.status == "pending":
            order.status = "cancelled"
            order.cancelled_at = now
            order.cancel_reason = fail_reason
            restore_order_inventory(db, order)
            record_status_history(
                db,
                order_id=order.id,
                from_status=old_status,
                to_status="cancelled",
                changed_by_user_id=None,
                note="Cancelled via verified Razorpay webhook (payment.failed).",
            )
        db.add(
            Payment(
                order_id=order.id,
                provider="razorpay",
                razorpay_order_id=rp_order_id,
                razorpay_payment_id=rp_payment_id,
                webhook_event_id=event_id,
                amount=order.total_amount,
                currency=order.currency,
                status="failed",
                failure_reason=fail_reason,
            )
        )
        create_order_notification(
            db,
            user_id=order.user_id,
            order_id=order.id,
            recipient_email=order.user.email if order.user else None,
            event_type="payment_failed",
            subject=f"Payment Failed — Order {order.order_number}",
            message=f"Payment for order {order.order_number} could not be completed. Eligible reserved inventory has been restored.",
            dedupe_key=f"order:{order.id}:payment_failed:webhook",
            context=build_order_email_context(order, note=fail_reason),
        )
        wh_event.processing_status = "processed"
        wh_event.processed_at = now
        db.commit()
        return {"status": "processed", "event": event_name, "order_number": order.order_number}

    wh_event.processing_status = "ignored"
    wh_event.note = f"Unhandled event type: {event_name}"
    wh_event.processed_at = now
    db.commit()
    return {"status": "ignored", "event": event_name}


@router.get("/orders", response_model=List[OrderDetailResponse])
def list_my_orders(user=Depends(_resolve_db_user), db: Session = Depends(get_db)):
    orders = list(
        db.scalars(
            select(Order)
            .options(
                joinedload(Order.user),
                joinedload(Order.items),
                joinedload(Order.payments),
                joinedload(Order.status_history),
            )
            .where(Order.user_id == user.id)
            .order_by(Order.created_at.desc())
        )
        .unique()
        .all()
    )
    return [OrderDetailResponse.model_validate(serialize_order_detail(o)) for o in orders]


@router.get("/orders/{order_id}", response_model=OrderDetailResponse)
def get_my_order(
    order_id: int, user=Depends(_resolve_db_user), db: Session = Depends(get_db)
):
    order = load_order_full(db, order_id)
    if order is None or order.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")
    return OrderDetailResponse.model_validate(serialize_order_detail(order))


@router.post("/orders/{order_id}/cancel", response_model=OrderDetailResponse)
def cancel_my_order(
    order_id: int,
    payload: OrderCancelRequest,
    user=Depends(_resolve_db_user),
    db: Session = Depends(get_db),
):
    order = load_order_full(db, order_id)
    if order is None or order.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")
    if order.status not in CUSTOMER_CANCELLABLE_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Orders with status '{order.status}' cannot be cancelled.",
        )

    old_status = order.status
    order.status = "cancelled"
    order.cancelled_at = datetime.datetime.now(datetime.timezone.utc)
    order.cancel_reason = (payload.reason or "Cancelled by customer.").strip()
    restored = restore_order_inventory(db, order)
    record_status_history(
        db,
        order_id=order.id,
        from_status=old_status,
        to_status="cancelled",
        changed_by_user_id=user.id,
        note=f"{order.cancel_reason} (inventory_restored={restored})",
    )
    create_order_notification(
        db,
        user_id=user.id,
        order_id=order.id,
        recipient_email=user.email,
        event_type="order_cancelled",
        subject=f"Order Cancelled — {order.order_number}",
        message=f"Your order {order.order_number} has been cancelled.",
        dedupe_key=f"order:{order.id}:status:cancelled",
        context=build_order_email_context(order, note=order.cancel_reason),
    )
    db.commit()
    return OrderDetailResponse.model_validate(serialize_order_detail(load_order_full(db, order.id)))


@router.post("/orders/{order_id}/return", response_model=OrderDetailResponse)
def request_order_return(
    order_id: int,
    payload: OrderReturnRequest,
    user=Depends(_resolve_db_user),
    db: Session = Depends(get_db),
):
    order = load_order_full(db, order_id)
    if order is None or order.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")
    if order.status != "delivered":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only delivered orders are eligible for return requests.",
        )
    if order.return_requested_at is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A return request has already been submitted for this order.",
        )

    order.return_requested_at = datetime.datetime.now(datetime.timezone.utc)
    order.return_reason = payload.reason.strip()
    record_status_history(
        db,
        order_id=order.id,
        from_status=order.status,
        to_status=order.status,
        changed_by_user_id=user.id,
        note=f"Return requested by customer: {order.return_reason}",
    )
    create_order_notification(
        db,
        user_id=user.id,
        order_id=order.id,
        recipient_email=user.email,
        event_type="return_requested",
        subject=f"Return Request Received — {order.order_number}",
        message=f"Your return request for order {order.order_number} is under review.",
        dedupe_key=f"order:{order.id}:return_requested",
        context=build_order_email_context(order, note=order.return_reason),
    )
    db.commit()
    return OrderDetailResponse.model_validate(serialize_order_detail(load_order_full(db, order.id)))


# ---------------------------------------------------------------------------
# NOTIFICATIONS
# ---------------------------------------------------------------------------


@router.get("/notifications", response_model=List[NotificationResponse])
def list_my_notifications(user=Depends(_resolve_db_user), db: Session = Depends(get_db)):
    return list(
        db.scalars(
            select(Notification)
            .where(Notification.user_id == user.id)
            .order_by(Notification.created_at.desc())
            .limit(50)
        ).all()
    )


@router.patch("/notifications/{notification_id}/read", response_model=NotificationResponse)
def mark_notification_read(
    notification_id: int, user=Depends(_resolve_db_user), db: Session = Depends(get_db)
):
    note = db.scalar(
        select(Notification).where(
            Notification.id == notification_id, Notification.user_id == user.id
        )
    )
    if note is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found.")
    note.is_read = True
    db.commit()
    db.refresh(note)
    return note


@router.post("/internal/notifications/retry")
def cron_retry_notifications(
    request: Request,
    batch_size: int = Query(default=25, ge=1, le=100),
    db: Session = Depends(get_db),
):
    """Cron-safe endpoint to retry temporary notification failures using CRON_SECRET."""
    settings = get_settings()
    if not settings.cron_secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="CRON_SECRET is not configured on the server.",
        )
    auth_header = request.headers.get("authorization", "")
    expected = f"Bearer {settings.cron_secret}"
    if not hmac.compare_digest(auth_header.strip(), expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing cron authorization token.",
        )
    return retry_pending_notifications(db, batch_size=batch_size)
