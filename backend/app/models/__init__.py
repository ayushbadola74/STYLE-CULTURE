"""Export all SQLAlchemy ORM models so Base.metadata registers every table."""

from app.models.catalog import Category, Inventory, Product, ProductImage
from app.models.commerce import (
    Address,
    Cart,
    CartItem,
    Notification,
    OrderStatusHistory,
    Payment,
    WebhookEvent,
    WishlistItem,
)
from app.models.marketplace import (
    Brand,
    Collection,
    CollectionProduct,
    HomepageSection,
    ProductVariant,
)
from app.models.order import DeliveryHub, Order, OrderItem
from app.models.tryon import VirtualTryOnJob
from app.models.user import User

__all__ = [
    "User",
    "Category",
    "Brand",
    "Collection",
    "CollectionProduct",
    "Product",
    "ProductImage",
    "ProductVariant",
    "Inventory",
    "HomepageSection",
    "DeliveryHub",
    "Order",
    "OrderItem",
    "Cart",
    "CartItem",
    "WishlistItem",
    "Address",
    "Payment",
    "OrderStatusHistory",
    "Notification",
    "WebhookEvent",
    "VirtualTryOnJob",
]
