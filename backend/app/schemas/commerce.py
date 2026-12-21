"""Pydantic v2 schemas for Phase 8: Cart, Wishlist, Addresses, Checkout, Razorpay, Orders, Notifications."""

from __future__ import annotations

import re
from datetime import datetime
from decimal import Decimal
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

INDIAN_PINCODE_RE = re.compile(r"^[1-9][0-9]{5}$")
INDIAN_PHONE_RE = re.compile(r"^(?:\+91[\-\s]?)?[6-9][0-9]{9}$")

AddressType = Literal["home", "work", "other"]
CommerceOrderStatus = Literal[
    "pending",
    "confirmed",
    "processing",
    "packed",
    "shipped",
    "out_for_delivery",
    "delivered",
    "cancelled",
    "returned",
]
PaymentStatus = Literal["pending", "authorized", "paid", "failed", "refunded"]


# ---------------------------------------------------------------------------
# CART
# ---------------------------------------------------------------------------


class CartItemAddRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    product_id: int = Field(gt=0)
    variant_id: Optional[int] = Field(default=None, gt=0)
    size: Optional[str] = Field(default=None, max_length=30)
    color: Optional[str] = Field(default=None, max_length=50)
    quantity: int = Field(default=1, ge=1, le=20)


class CartItemUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    quantity: int = Field(ge=1, le=20)


class CartMergeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    items: List[CartItemAddRequest] = Field(default_factory=list, max_length=50)


class CartItemResponse(BaseModel):
    id: int
    product_id: int
    variant_id: Optional[int] = None
    sku: str
    name: str
    brand: str
    image: Optional[str] = None
    size: Optional[str] = None
    color: Optional[str] = None
    quantity: int
    unit_price: Decimal
    original_unit_price: Decimal
    discount_percentage: Decimal
    line_total: Decimal
    available_stock: Optional[int] = None
    is_available: bool = True
    availability_message: Optional[str] = None


class CartSummaryResponse(BaseModel):
    items: List[CartItemResponse] = Field(default_factory=list)
    item_count: int = 0
    subtotal: Decimal = Decimal("0.00")
    discount_amount: Decimal = Decimal("0.00")
    shipping_charge: Decimal = Decimal("0.00")
    total_amount: Decimal = Decimal("0.00")
    free_shipping_threshold: Decimal = Decimal("1499.00")
    currency: str = "INR"


# ---------------------------------------------------------------------------
# WISHLIST
# ---------------------------------------------------------------------------


class WishlistAddRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    product_id: int = Field(gt=0)
    variant_id: Optional[int] = Field(default=None, gt=0)
    size: Optional[str] = Field(default=None, max_length=30)
    color: Optional[str] = Field(default=None, max_length=50)


class WishlistItemResponse(BaseModel):
    id: int
    product_id: int
    variant_id: Optional[int] = None
    sku: str
    name: str
    brand: str
    category: str
    price: Decimal
    discount_percentage: Decimal
    image: Optional[str] = None
    size: Optional[str] = None
    color: Optional[str] = None
    rating: Optional[Decimal] = None
    is_demo: bool = False
    is_active: bool = True
    created_at: datetime


# ---------------------------------------------------------------------------
# ADDRESSES
# ---------------------------------------------------------------------------


class AddressBase(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    phone: str = Field(min_length=10, max_length=20)
    address_line: str = Field(min_length=5, max_length=500)
    landmark: Optional[str] = Field(default=None, max_length=200)
    city: str = Field(min_length=2, max_length=100)
    state: str = Field(min_length=2, max_length=100)
    pincode: str = Field(min_length=6, max_length=6)
    address_type: AddressType = "home"
    is_default: bool = False

    @field_validator("phone")
    @classmethod
    def _validate_indian_phone(cls, value: str) -> str:
        cleaned = re.sub(r"\s+", " ", value.strip())
        if not INDIAN_PHONE_RE.match(cleaned.replace(" ", "").replace("-", "")):
            raise ValueError("Enter a valid 10-digit Indian mobile number (optionally prefixed with +91).")
        return cleaned

    @field_validator("pincode")
    @classmethod
    def _validate_indian_pincode(cls, value: str) -> str:
        cleaned = value.strip()
        if not INDIAN_PINCODE_RE.match(cleaned):
            raise ValueError("Enter a valid 6-digit Indian PIN code.")
        return cleaned


class AddressCreate(AddressBase):
    model_config = ConfigDict(extra="forbid")


class AddressUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    full_name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    phone: Optional[str] = Field(default=None, min_length=10, max_length=20)
    address_line: Optional[str] = Field(default=None, min_length=5, max_length=500)
    landmark: Optional[str] = Field(default=None, max_length=200)
    city: Optional[str] = Field(default=None, min_length=2, max_length=100)
    state: Optional[str] = Field(default=None, min_length=2, max_length=100)
    pincode: Optional[str] = Field(default=None, min_length=6, max_length=6)
    address_type: Optional[AddressType] = None
    is_default: Optional[bool] = None

    @field_validator("phone")
    @classmethod
    def _validate_opt_phone(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = re.sub(r"\s+", " ", value.strip())
        if not INDIAN_PHONE_RE.match(cleaned.replace(" ", "").replace("-", "")):
            raise ValueError("Enter a valid 10-digit Indian mobile number (optionally prefixed with +91).")
        return cleaned

    @field_validator("pincode")
    @classmethod
    def _validate_opt_pincode(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        if not INDIAN_PINCODE_RE.match(cleaned):
            raise ValueError("Enter a valid 6-digit Indian PIN code.")
        return cleaned


class AddressResponse(AddressBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    created_at: datetime
    updated_at: datetime


# ---------------------------------------------------------------------------
# CHECKOUT, ORDERS & PAYMENTS
# ---------------------------------------------------------------------------


class CheckoutOrderRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    address_id: int = Field(gt=0)
    notes: Optional[str] = Field(default=None, max_length=500)
    idempotency_key: Optional[str] = Field(default=None, max_length=80)


class PaymentVerifyRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    order_id: int = Field(gt=0)
    razorpay_order_id: str = Field(min_length=1, max_length=80)
    razorpay_payment_id: str = Field(min_length=1, max_length=80)
    razorpay_signature: str = Field(min_length=1, max_length=255)


class PaymentFailureRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    order_id: int = Field(gt=0)
    razorpay_order_id: Optional[str] = Field(default=None, max_length=80)
    reason: Optional[str] = Field(default=None, max_length=400)


class OrderCancelRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reason: Optional[str] = Field(default=None, max_length=400)


class OrderReturnRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    reason: str = Field(min_length=5, max_length=400)


class AdminOrderStatusUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: CommerceOrderStatus
    note: Optional[str] = Field(default=None, max_length=400)


class OrderItemDetailResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    product_id: int
    variant_id: Optional[int] = None
    product_name_snapshot: Optional[str] = None
    product_sku_snapshot: Optional[str] = None
    product_brand_snapshot: Optional[str] = None
    product_image_snapshot: Optional[str] = None
    size: Optional[str] = None
    color: Optional[str] = None
    discount_percentage: Decimal = Decimal("0.00")
    quantity: int
    unit_price: Decimal
    line_total: Decimal


class OrderStatusHistoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    from_status: Optional[str] = None
    to_status: str
    changed_by_user_id: Optional[int] = None
    note: Optional[str] = None
    created_at: datetime


class PaymentRecordResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    provider: str
    razorpay_order_id: Optional[str] = None
    razorpay_payment_id: Optional[str] = None
    amount: Decimal
    currency: str
    status: str
    failure_reason: Optional[str] = None
    created_at: datetime


class OrderDetailResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    order_number: str
    user_id: int
    customer_email: Optional[str] = None
    customer_name: Optional[str] = None
    status: str
    payment_status: str
    payment_method: str
    razorpay_order_id: Optional[str] = None
    razorpay_payment_id: Optional[str] = None
    currency: str
    subtotal: Decimal
    discount_amount: Decimal
    shipping_charge: Decimal
    total_amount: Decimal
    shipping_address: Optional[str] = None
    shipping_address_snapshot: Optional[dict] = None
    notes: Optional[str] = None
    inventory_deducted: bool
    inventory_restored: bool
    cancelled_at: Optional[datetime] = None
    cancel_reason: Optional[str] = None
    return_requested_at: Optional[datetime] = None
    return_reason: Optional[str] = None
    items: List[OrderItemDetailResponse] = Field(default_factory=list)
    payments: List[PaymentRecordResponse] = Field(default_factory=list)
    status_history: List[OrderStatusHistoryResponse] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


class RazorpayOrderPayload(BaseModel):
    configured: bool
    mode: str
    key_id: Optional[str] = None
    razorpay_order_id: Optional[str] = None
    amount_paise: int
    currency: str = "INR"
    message: Optional[str] = None


class CheckoutOrderResponse(BaseModel):
    order: OrderDetailResponse
    razorpay: RazorpayOrderPayload


class NotificationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    order_id: Optional[int] = None
    event_type: str
    channel: str
    subject: str
    message: str
    delivery_status: str
    is_read: bool
    created_at: datetime
