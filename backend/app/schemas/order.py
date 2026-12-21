"""DeliveryHub, Order, and OrderItem Pydantic schemas."""

from __future__ import annotations

from datetime import datetime
from decimal import Decimal
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

OrderStatus = Literal["pending", "confirmed", "packed", "shipped", "delivered", "cancelled"]


class DeliveryHubBase(BaseModel):
    code: str = Field(min_length=1, max_length=32)
    name: str = Field(min_length=1, max_length=150)
    city: str = Field(min_length=1, max_length=100)
    state: str = Field(min_length=1, max_length=100)
    pincode: str = Field(min_length=3, max_length=20)
    address: Optional[str] = None
    is_active: bool = True


class DeliveryHubCreate(DeliveryHubBase):
    pass


class DeliveryHubResponse(DeliveryHubBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime
    updated_at: datetime


class OrderItemBase(BaseModel):
    product_id: int
    size: Optional[str] = Field(default=None, max_length=20)
    quantity: int = Field(gt=0)
    unit_price: Decimal = Field(ge=0)


class OrderItemCreate(OrderItemBase):
    pass


class OrderItemResponse(OrderItemBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    order_id: int
    line_total: Decimal
    created_at: datetime
    updated_at: datetime


class OrderBase(BaseModel):
    user_id: int
    delivery_hub_id: Optional[int] = None
    currency: str = Field(default="INR", min_length=3, max_length=3)
    discount_amount: Decimal = Field(default=Decimal("0.00"), ge=0)
    shipping_address: Optional[str] = None
    notes: Optional[str] = None


class OrderCreate(OrderBase):
    items: List[OrderItemCreate] = Field(min_length=1)


class OrderStatusUpdate(BaseModel):
    status: OrderStatus


class OrderResponse(OrderBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    order_number: str
    status: OrderStatus
    subtotal: Decimal
    total_amount: Decimal
    items: List[OrderItemResponse] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime
