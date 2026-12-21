"""
Idempotent development/demonstration catalog seeding script for STYLE CULTURE.

IMPORTANT:
- All seeded categories, products, delivery hub, and inventory counts are
  DEMONSTRATION DATA ONLY — not real warehouse stock, live fulfillment, or
  guaranteed delivery timelines.
- Safe to run repeatedly: existing hubs, categories, products, images, and
  inventory records are NEVER overwritten, deleted, or duplicated.

Usage (from repository root):
    python backend/scripts/seed_demo_catalog.py
"""

from __future__ import annotations

import sys
from decimal import Decimal
from pathlib import Path
from typing import Any, Dict, List

# Allow running directly from repository root or backend/
_BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

from sqlalchemy import func, select
from sqlalchemy.exc import SQLAlchemyError

from app.core.config import get_settings
from app.db.session import dispose_engine, get_session_factory
from app.models.catalog import Category, Inventory, Product, ProductImage
from app.models.order import DeliveryHub

DEMO_NOTE = (
    "Demo catalog item for development and presentation only. "
    "Prices and inventory counts are illustrative sample values."
)

DEMO_HUB = {
    "code": "DEMO-HUB-01",
    "name": "STYLE CULTURE Demo Hub (Sample Data)",
    "city": "New Delhi",
    "state": "Delhi",
    "pincode": "110001",
    "address": "Sample demonstration hub record — not a live fulfillment center.",
    "is_active": True,
}

DEMO_CATEGORIES: List[Dict[str, str]] = [
    {"name": "Shirts", "slug": "shirts", "description": "Linen, cotton, and evening shirts (demo data)."},
    {"name": "T-shirts", "slug": "t-shirts", "description": "Essential boxy and oversized tees (demo data)."},
    {"name": "Polo Shirts", "slug": "polo-shirts", "description": "Ribbed and tailored polo shirts (demo data)."},
    {"name": "Jeans", "slug": "jeans", "description": "Relaxed and straight-fit denim (demo data)."},
    {"name": "Trousers", "slug": "trousers", "description": "Tailored pleated trousers and chinos (demo data)."},
    {"name": "Jackets", "slug": "jackets", "description": "Overshirts, chore coats, and layering jackets (demo data)."},
    {"name": "Sweaters", "slug": "sweaters", "description": "Knitwear and seasonal pullovers (demo data)."},
    {"name": "Sneakers", "slug": "sneakers", "description": "Minimal and retro lifestyle sneakers (demo data)."},
    {"name": "Formal Shoes", "slug": "formal-shoes", "description": "Loafers and Chelsea boots (demo data)."},
    {"name": "Watches & Accessories", "slug": "watches-accessories", "description": "Minimal watches, belts, bags, and eyewear (demo data)."},
]

DEMO_PRODUCTS: List[Dict[str, Any]] = [
    # SHIRTS (6)
    {
        "sku": "SC-DEMO-001", "external_id": "demo_p1", "category_slug": "shirts",
        "name": "Black Oversized Linen Shirt", "brand": "NOVA STUDIO",
        "price": Decimal("899.00"), "discount_percentage": Decimal("10.00"),
        "color": "Black", "style": "Smart Casual", "gender": "Men",
        "occasions": ["Dinner", "Date", "Casual", "Everyday"],
        "sizes": ["S", "M", "L", "XL"], "rating": Decimal("4.80"),
        "image": "https://images.unsplash.com/photo-1596755094514-f87e34085b2c?q=80&w=800&auto=format&fit=crop",
        "why_suits": "Relaxed monochrome silhouette balances athletic and average frames.",
    },
    {
        "sku": "SC-DEMO-002", "external_id": "demo_p2", "category_slug": "shirts",
        "name": "Structured Off-White Cotton Shirt", "brand": "ATELIER ROUGE",
        "price": Decimal("1199.00"), "discount_percentage": Decimal("0.00"),
        "color": "Off-White", "style": "Minimal", "gender": "Men",
        "occasions": ["Office", "Interview", "Dinner"],
        "sizes": ["S", "M", "L", "XL"], "rating": Decimal("4.90"),
        "image": "https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?q=80&w=800&auto=format&fit=crop",
        "why_suits": "Clean ivory tone delivers sharp contrast across warm and neutral undertones.",
    },
    {
        "sku": "SC-DEMO-003", "external_id": "demo_p3", "category_slug": "shirts",
        "name": "Sage Green Oxford Casual Shirt", "brand": "URBAN TAILOR",
        "price": Decimal("1299.00"), "discount_percentage": Decimal("15.00"),
        "color": "Green", "style": "Casual", "gender": "Men",
        "occasions": ["College", "Travel", "Dinner"],
        "sizes": ["S", "M", "L"], "rating": Decimal("4.75"),
        "image": "https://images.unsplash.com/photo-1607345366928-199ea26cfe3e?q=80&w=800&auto=format&fit=crop",
        "why_suits": "Muted sage elevates casual outfits with an understated editorial palette.",
    },
    {
        "sku": "SC-DEMO-004", "external_id": "demo_p4", "category_slug": "shirts",
        "name": "Classic Silk-Blend Evening Blouse", "brand": "MAISON NOIR",
        "price": Decimal("1499.00"), "discount_percentage": Decimal("10.00"),
        "color": "Beige", "style": "Formal", "gender": "Women",
        "occasions": ["Party", "Dinner", "Wedding", "Office"],
        "sizes": ["XS", "S", "M", "L"], "rating": Decimal("4.90"),
        "image": "https://images.unsplash.com/photo-1564257631407-4deb1f99d992?q=80&w=800&auto=format&fit=crop",
        "why_suits": "Fluid drape creates refined structure for evening and office looks.",
    },
    {
        "sku": "SC-DEMO-005", "external_id": "demo_p5", "category_slug": "shirts",
        "name": "Striped Resort Collar Cuban Shirt", "brand": "SOLARIS",
        "price": Decimal("999.00"), "discount_percentage": Decimal("5.00"),
        "color": "White", "style": "Trendy", "gender": "Men",
        "occasions": ["Travel", "Party", "Casual"],
        "sizes": ["S", "M", "L", "XL"], "rating": Decimal("4.65"),
        "image": "https://images.unsplash.com/photo-1598033129183-c4f50c736f10?q=80&w=800&auto=format&fit=crop",
        "why_suits": "Vertical stripes visually elongate the torso for relaxed daywear.",
    },
    {
        "sku": "SC-DEMO-006", "external_id": "demo_p6", "category_slug": "shirts",
        "name": "Ivory Poplin Tailored Shirt", "brand": "MAISON NOIR",
        "price": Decimal("1149.00"), "discount_percentage": Decimal("0.00"),
        "color": "Ivory", "style": "Minimal", "gender": "Women",
        "occasions": ["Office", "Interview", "Dinner", "College"],
        "sizes": ["XS", "S", "M", "L"], "rating": Decimal("4.80"),
        "image": "https://images.unsplash.com/photo-1434389677669-e08b4cac3105?q=80&w=800&auto=format&fit=crop",
        "why_suits": "Crisp collar framing transitions seamlessly from desk to dinner.",
    },
    # T-SHIRTS (3)
    {
        "sku": "SC-DEMO-007", "external_id": "demo_p7", "category_slug": "t-shirts",
        "name": "Charcoal Heavyweight Oversized Tee", "brand": "RAW EDITIONS",
        "price": Decimal("699.00"), "discount_percentage": Decimal("0.00"),
        "color": "Charcoal", "style": "Streetwear", "gender": "Men",
        "occasions": ["College", "Everyday", "Casual"],
        "sizes": ["S", "M", "L", "XL"], "rating": Decimal("4.70"),
        "image": "https://images.unsplash.com/photo-1521572267360-ee0c2909d518?q=80&w=800&auto=format&fit=crop",
        "why_suits": "Structured 240 GSM drape holds clean shoulder lines.",
    },
    {
        "sku": "SC-DEMO-008", "external_id": "demo_p8", "category_slug": "t-shirts",
        "name": "Pure White Essential Boxy Tee", "brand": "BASIC ARCHIVE",
        "price": Decimal("499.00"), "discount_percentage": Decimal("0.00"),
        "color": "White", "style": "Minimal", "gender": "Unisex",
        "occasions": ["College", "Casual", "Travel", "Everyday"],
        "sizes": ["XS", "S", "M", "L", "XL"], "rating": Decimal("4.60"),
        "image": "https://images.unsplash.com/photo-1583743814966-8936f5b7be1a?q=80&w=800&auto=format&fit=crop",
        "why_suits": "Foundational monochrome base layer for budget-conscious wardrobes.",
    },
    {
        "sku": "SC-DEMO-009", "external_id": "demo_p9", "category_slug": "t-shirts",
        "name": "Soft Sand Relaxed Fit Tee", "brand": "BASIC ARCHIVE",
        "price": Decimal("549.00"), "discount_percentage": Decimal("10.00"),
        "color": "Beige", "style": "Casual", "gender": "Women",
        "occasions": ["College", "Casual", "Travel"],
        "sizes": ["XS", "S", "M", "L"], "rating": Decimal("4.55"),
        "image": "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?q=80&w=800&auto=format&fit=crop",
        "why_suits": "Warm neutral shade pairs effortlessly with denim and ivory trousers.",
    },
    # POLO SHIRTS (2)
    {
        "sku": "SC-DEMO-010", "external_id": "demo_p10", "category_slug": "polo-shirts",
        "name": "Vintage Ribbed Navy Polo", "brand": "NOVA STUDIO",
        "price": Decimal("899.00"), "discount_percentage": Decimal("12.00"),
        "color": "Navy", "style": "Old Money", "gender": "Men",
        "occasions": ["Dinner", "College", "Date"],
        "sizes": ["S", "M", "L", "XL"], "rating": Decimal("4.75"),
        "image": "https://images.unsplash.com/photo-1581655353564-df123a1eb820?q=80&w=800&auto=format&fit=crop",
        "why_suits": "Fitted ribbed collar adds classic structure without stiffness.",
    },
    {
        "sku": "SC-DEMO-011", "external_id": "demo_p11", "category_slug": "polo-shirts",
        "name": "Cream Knit Short-Sleeve Polo", "brand": "ATELIER ROUGE",
        "price": Decimal("999.00"), "discount_percentage": Decimal("0.00"),
        "color": "Cream", "style": "Old Money", "gender": "Unisex",
        "occasions": ["Date", "Dinner", "Travel", "Office"],
        "sizes": ["XS", "S", "M", "L"], "rating": Decimal("4.85"),
        "image": "https://images.unsplash.com/photo-1509631179647-0177331693ae?q=80&w=800&auto=format&fit=crop",
        "why_suits": "Soft knit texture refines smart-casual palettes cleanly.",
    },
    # JEANS (2)
    {
        "sku": "SC-DEMO-012", "external_id": "demo_p12", "category_slug": "jeans",
        "name": "Relaxed Straight Washed Denim", "brand": "DENIM LAB",
        "price": Decimal("1399.00"), "discount_percentage": Decimal("15.00"),
        "color": "Blue", "style": "Smart Casual", "gender": "Men",
        "occasions": ["College", "Dinner", "Date", "Everyday"],
        "sizes": ["30", "32", "34", "36"], "rating": Decimal("4.80"),
        "image": "https://images.unsplash.com/photo-1542272604-780c36856d67?q=80&w=800&auto=format&fit=crop",
        "why_suits": "Mid-rise straight leg elongates proportions cleanly.",
    },
    {
        "sku": "SC-DEMO-013", "external_id": "demo_p13", "category_slug": "jeans",
        "name": "High-Rise Straight Ecru Jeans", "brand": "DENIM LAB",
        "price": Decimal("1449.00"), "discount_percentage": Decimal("10.00"),
        "color": "Ivory", "style": "Minimal", "gender": "Women",
        "occasions": ["College", "Casual", "Date", "Travel"],
        "sizes": ["26", "28", "30", "32"], "rating": Decimal("4.75"),
        "image": "https://images.unsplash.com/photo-1483985988355-763728e1935b?q=80&w=800&auto=format&fit=crop",
        "why_suits": "Neutral ecru denim elevates minimalist capsule outfits.",
    },
    # TROUSERS (4)
    {
        "sku": "SC-DEMO-014", "external_id": "demo_p14", "category_slug": "trousers",
        "name": "Black Tailored Pleated Trousers", "brand": "ATELIER ROUGE",
        "price": Decimal("1599.00"), "discount_percentage": Decimal("0.00"),
        "color": "Black", "style": "Old Money", "gender": "Unisex",
        "occasions": ["Office", "Interview", "Dinner", "Formal"],
        "sizes": ["28", "30", "32", "34"], "rating": Decimal("4.90"),
        "image": "https://images.unsplash.com/photo-1506629082955-511b1aa562c8?q=80&w=800&auto=format&fit=crop",
        "why_suits": "Single-pleat construction balances drape and everyday comfort.",
    },
    {
        "sku": "SC-DEMO-015", "external_id": "demo_p15", "category_slug": "trousers",
        "name": "Beige Wide-Leg Minimal Chinos", "brand": "BASIC ARCHIVE",
        "price": Decimal("1099.00"), "discount_percentage": Decimal("10.00"),
        "color": "Beige", "style": "Minimal", "gender": "Men",
        "occasions": ["Casual", "College", "Travel", "Dinner"],
        "sizes": ["30", "32", "34"], "rating": Decimal("4.70"),
        "image": "https://images.unsplash.com/photo-1624378439575-d8705ad7ae80?q=80&w=800&auto=format&fit=crop",
        "why_suits": "Versatile beige base pairs naturally with dark or pastel tops.",
    },
    {
        "sku": "SC-DEMO-016", "external_id": "demo_p16", "category_slug": "trousers",
        "name": "Vintage Charcoal Cargo Trousers", "brand": "RAW EDITIONS",
        "price": Decimal("1299.00"), "discount_percentage": Decimal("5.00"),
        "color": "Charcoal", "style": "Streetwear", "gender": "Unisex",
        "occasions": ["College", "Casual", "Travel"],
        "sizes": ["28", "30", "32", "34"], "rating": Decimal("4.75"),
        "image": "https://images.unsplash.com/photo-1517445312882-bc9910d016b7?q=80&w=800&auto=format&fit=crop",
        "why_suits": "Clean utility silhouette tailored for modern streetwear.",
    },
    {
        "sku": "SC-DEMO-017", "external_id": "demo_p17", "category_slug": "trousers",
        "name": "High-Waist Tailored Crepe Trousers", "brand": "MAISON NOIR",
        "price": Decimal("1699.00"), "discount_percentage": Decimal("0.00"),
        "color": "Ivory", "style": "Formal", "gender": "Women",
        "occasions": ["Office", "Party", "Interview", "Dinner"],
        "sizes": ["26", "28", "30", "32"], "rating": Decimal("4.90"),
        "image": "https://images.unsplash.com/photo-1594633312681-425c7b97ccd1?q=80&w=800&auto=format&fit=crop",
        "why_suits": "High-rise cut sharpens leg length across varied heights.",
    },
    # JACKETS (3)
    {
        "sku": "SC-DEMO-018", "external_id": "demo_p18", "category_slug": "jackets",
        "name": "Minimalist Utility Overshirt Jacket", "brand": "NOVA STUDIO",
        "price": Decimal("1799.00"), "discount_percentage": Decimal("10.00"),
        "color": "Olive", "style": "Smart Casual", "gender": "Men",
        "occasions": ["Casual", "Travel", "Dinner"],
        "sizes": ["S", "M", "L", "XL"], "rating": Decimal("4.80"),
        "image": "https://images.unsplash.com/photo-1548883354-7622d03aca27?q=80&w=800&auto=format&fit=crop",
        "why_suits": "Lightweight layering piece adds clean shoulder structure.",
    },
    {
        "sku": "SC-DEMO-019", "external_id": "demo_p19", "category_slug": "jackets",
        "name": "Classic Faux Leather Biker Jacket", "brand": "RAW EDITIONS",
        "price": Decimal("2899.00"), "discount_percentage": Decimal("20.00"),
        "color": "Black", "style": "Streetwear", "gender": "Unisex",
        "occasions": ["Party", "Date", "Travel"],
        "sizes": ["S", "M", "L"], "rating": Decimal("4.85"),
        "image": "https://images.unsplash.com/photo-1551028719-00167b16eac5?q=80&w=800&auto=format&fit=crop",
        "why_suits": "Sharp outer layer adds edge over minimal tees and denim.",
    },
    {
        "sku": "SC-DEMO-020", "external_id": "demo_p20", "category_slug": "jackets",
        "name": "Structured Wool-Blend Blazer", "brand": "ATELIER ROUGE",
        "price": Decimal("3499.00"), "discount_percentage": Decimal("15.00"),
        "color": "Black", "style": "Formal", "gender": "Unisex",
        "occasions": ["Wedding", "Interview", "Formal", "Party"],
        "sizes": ["38", "40", "42"], "rating": Decimal("4.95"),
        "image": "https://images.unsplash.com/photo-1507679799987-c73779587ccf?q=80&w=800&auto=format&fit=crop",
        "why_suits": "Defined lapels and tailored waist elevate formal ensembles.",
    },
    # SWEATERS (2)
    {
        "sku": "SC-DEMO-021", "external_id": "demo_p21", "category_slug": "sweaters",
        "name": "Heavyweight Oatmeal Knit Crewneck", "brand": "BASIC ARCHIVE",
        "price": Decimal("1499.00"), "discount_percentage": Decimal("10.00"),
        "color": "Beige", "style": "Old Money", "gender": "Unisex",
        "occasions": ["Casual", "Travel", "Dinner"],
        "sizes": ["S", "M", "L", "XL"], "rating": Decimal("4.80"),
        "image": "https://images.unsplash.com/photo-1620799140408-edc6dcb6d633?q=80&w=800&auto=format&fit=crop",
        "why_suits": "Textured neutral knit layers cleanly over collared shirts.",
    },
    {
        "sku": "SC-DEMO-022", "external_id": "demo_p22", "category_slug": "sweaters",
        "name": "Monochrome Relaxed Hoodie", "brand": "STREET LAB",
        "price": Decimal("1599.00"), "discount_percentage": Decimal("0.00"),
        "color": "Black", "style": "Streetwear", "gender": "Unisex",
        "occasions": ["College", "Casual", "Travel"],
        "sizes": ["S", "M", "L", "XL"], "rating": Decimal("4.75"),
        "image": "https://images.unsplash.com/photo-1556905055-8f358a7a47b2?q=80&w=800&auto=format&fit=crop",
        "why_suits": "Dropped-shoulder cut suits laid-back everyday styling.",
    },
    # SNEAKERS (2)
    {
        "sku": "SC-DEMO-023", "external_id": "demo_p23", "category_slug": "sneakers",
        "name": "Minimalist White Court Sneakers", "brand": "PEDRO & CO",
        "price": Decimal("1499.00"), "discount_percentage": Decimal("10.00"),
        "color": "White", "style": "Smart Casual", "gender": "Unisex",
        "occasions": ["Dinner", "Date", "Office", "Casual", "College"],
        "sizes": ["UK 6", "UK 7", "UK 8", "UK 9", "UK 10"], "rating": Decimal("4.90"),
        "image": "https://images.unsplash.com/photo-1560769629-975ec94e6a86?q=80&w=800&auto=format&fit=crop",
        "why_suits": "Clean low-profile sole complements trousers and denim alike.",
    },
    {
        "sku": "SC-DEMO-024", "external_id": "demo_p24", "category_slug": "sneakers",
        "name": "Retro Chunky Sole Trainers", "brand": "STREET LAB",
        "price": Decimal("1299.00"), "discount_percentage": Decimal("15.00"),
        "color": "White", "style": "Streetwear", "gender": "Unisex",
        "occasions": ["College", "Casual", "Travel"],
        "sizes": ["UK 6", "UK 7", "UK 8", "UK 9"], "rating": Decimal("4.70"),
        "image": "https://images.unsplash.com/photo-1552346154-21d32810aba3?q=80&w=800&auto=format&fit=crop",
        "why_suits": "Athletic sole profile grounds oversized silhouettes cleanly.",
    },
    # FORMAL SHOES (2)
    {
        "sku": "SC-DEMO-025", "external_id": "demo_p25", "category_slug": "formal-shoes",
        "name": "Espresso Suede Penny Loafers", "brand": "VERONA",
        "price": Decimal("2499.00"), "discount_percentage": Decimal("10.00"),
        "color": "Brown", "style": "Old Money", "gender": "Men",
        "occasions": ["Dinner", "Wedding", "Party", "Formal"],
        "sizes": ["UK 7", "UK 8", "UK 9", "UK 10"], "rating": Decimal("4.90"),
        "image": "https://images.unsplash.com/photo-1614252235316-8c857d38b5f4?q=80&w=800&auto=format&fit=crop",
        "why_suits": "Rich espresso tone anchors neutral and ivory outfits.",
    },
    {
        "sku": "SC-DEMO-026", "external_id": "demo_p26", "category_slug": "formal-shoes",
        "name": "Black Leather Chelsea Boots", "brand": "PEDRO & CO",
        "price": Decimal("2799.00"), "discount_percentage": Decimal("0.00"),
        "color": "Black", "style": "Minimal", "gender": "Unisex",
        "occasions": ["Dinner", "Party", "Date", "Office"],
        "sizes": ["UK 6", "UK 7", "UK 8", "UK 9", "UK 10"], "rating": Decimal("4.85"),
        "image": "https://images.unsplash.com/photo-1608256246200-53e635b5b65f?q=80&w=800&auto=format&fit=crop",
        "why_suits": "Sleek ankle line pairs cleanly with tailored and straight denim.",
    },
    # WATCHES & ACCESSORIES (4)
    {
        "sku": "SC-DEMO-027", "external_id": "demo_p27", "category_slug": "watches-accessories",
        "name": "Matte Black Minimal Dial Watch", "brand": "KRONOS",
        "price": Decimal("799.00"), "discount_percentage": Decimal("10.00"),
        "color": "Black", "style": "Minimal", "gender": "Unisex",
        "occasions": ["Everyday", "Office", "Dinner", "Date"],
        "sizes": ["ONE SIZE"], "rating": Decimal("4.75"),
        "image": "https://images.unsplash.com/photo-1524805444758-089113d48a6d?q=80&w=800&auto=format&fit=crop",
        "why_suits": "Clean 40mm dial adds refined balance without visual clutter.",
    },
    {
        "sku": "SC-DEMO-028", "external_id": "demo_p28", "category_slug": "watches-accessories",
        "name": "Full Grain Leather Dress Belt", "brand": "VERONA",
        "price": Decimal("399.00"), "discount_percentage": Decimal("0.00"),
        "color": "Black", "style": "Formal", "gender": "Men",
        "occasions": ["Office", "Dinner", "Wedding", "Interview"],
        "sizes": ["30", "32", "34", "36"], "rating": Decimal("4.80"),
        "image": "https://images.unsplash.com/photo-1624222247344-550fb60583dc?q=80&w=800&auto=format&fit=crop",
        "why_suits": "Silver buckle ties together formal shoes and monochrome tops.",
    },
    {
        "sku": "SC-DEMO-029", "external_id": "demo_p29", "category_slug": "watches-accessories",
        "name": "Minimalist Leather Tote Bag", "brand": "ATELIER ROUGE",
        "price": Decimal("1899.00"), "discount_percentage": Decimal("15.00"),
        "color": "Black", "style": "Minimal", "gender": "Unisex",
        "occasions": ["Office", "Travel", "College"],
        "sizes": ["ONE SIZE"], "rating": Decimal("4.85"),
        "image": "https://images.unsplash.com/photo-1544816155-12df9643f363?q=80&w=800&auto=format&fit=crop",
        "why_suits": "Architectural carryall suited for daily commuting and study.",
    },
    {
        "sku": "SC-DEMO-030", "external_id": "demo_p30", "category_slug": "watches-accessories",
        "name": "Dark Tint Retro Sunglasses", "brand": "SOLARIS",
        "price": Decimal("699.00"), "discount_percentage": Decimal("25.00"),
        "color": "Black", "style": "Trendy", "gender": "Unisex",
        "occasions": ["Travel", "Casual", "College"],
        "sizes": ["ONE SIZE"], "rating": Decimal("4.80"),
        "image": "https://images.unsplash.com/photo-1511499767150-a48a237f0083?q=80&w=800&auto=format&fit=crop",
        "why_suits": "Squared frame sharpens casual and travel ensembles.",
    },
]


def seed_catalog(session_factory=None) -> Dict[str, int]:
    """Seed demonstration catalog records idempotently without overwriting existing data."""
    if session_factory is None:
        settings = get_settings()
        if not settings.is_database_configured:
            raise RuntimeError("DATABASE_URL is not configured.")
        session_factory = get_session_factory()
        if session_factory is None:
            raise RuntimeError("Database session factory could not be initialized.")

    stats = {
        "hubs_created": 0,
        "categories_created": 0,
        "categories_skipped": 0,
        "products_created": 0,
        "products_skipped": 0,
        "images_created": 0,
        "inventory_created": 0,
    }

    with session_factory() as db:
        try:
            # 1. Demo delivery hub
            hub = db.scalar(select(DeliveryHub).where(DeliveryHub.code == DEMO_HUB["code"]))
            if hub is None:
                hub = DeliveryHub(**DEMO_HUB)
                db.add(hub)
                db.flush()
                stats["hubs_created"] += 1

            # 2. Categories (never overwrite existing)
            category_map: Dict[str, Category] = {}
            for cat_data in DEMO_CATEGORIES:
                existing_cat = db.scalar(
                    select(Category).where(
                        (func.lower(Category.slug) == cat_data["slug"].lower())
                        | (func.lower(Category.name) == cat_data["name"].lower())
                    )
                )
                if existing_cat is not None:
                    category_map[cat_data["slug"]] = existing_cat
                    stats["categories_skipped"] += 1
                    continue

                cat = Category(
                    name=cat_data["name"],
                    slug=cat_data["slug"],
                    description=cat_data["description"],
                    is_active=True,
                )
                db.add(cat)
                db.flush()
                category_map[cat_data["slug"]] = cat
                stats["categories_created"] += 1

            # 3. Products, Images, and Sample Inventory (never overwrite existing)
            for idx, item in enumerate(DEMO_PRODUCTS, start=1):
                existing_prod = db.scalar(
                    select(Product).where(
                        (func.lower(Product.sku) == item["sku"].lower())
                        | (func.lower(Product.external_id) == item["external_id"].lower())
                    )
                )
                if existing_prod is not None:
                    stats["products_skipped"] += 1
                    continue

                category = category_map[item["category_slug"]]
                product = Product(
                    sku=item["sku"],
                    external_id=item["external_id"],
                    name=item["name"],
                    brand=item["brand"],
                    description=f"{item['name']} by {item['brand']}. {DEMO_NOTE}",
                    category_id=category.id,
                    price=item["price"],
                    currency="INR",
                    discount_percentage=item["discount_percentage"],
                    color=item["color"],
                    style=item["style"],
                    gender=item["gender"],
                    occasions=item["occasions"],
                    sizes=item["sizes"],
                    rating=item["rating"],
                    why_suits=item["why_suits"],
                    affiliate_url=None,
                    is_active=True,
                )
                db.add(product)
                db.flush()
                stats["products_created"] += 1

                image = ProductImage(
                    product_id=product.id,
                    image_url=item["image"],
                    alt_text=f"{item['name']} (demo image)",
                    is_primary=True,
                    sort_order=0,
                )
                db.add(image)
                stats["images_created"] += 1

                for size_idx, size in enumerate(item["sizes"]):
                    # Deterministic sample inventory quantities (clearly demonstration data)
                    sample_qty = 8 + ((idx + size_idx) % 10)
                    inv = Inventory(
                        product_id=product.id,
                        hub_id=hub.id,
                        size=size,
                        quantity_available=sample_qty,
                        quantity_reserved=0,
                        reorder_threshold=3,
                    )
                    db.add(inv)
                    stats["inventory_created"] += 1

            db.commit()
            return stats
        except SQLAlchemyError:
            db.rollback()
            raise


def main() -> int:
    print("STYLE CULTURE — Development Catalog Seeder (DEMONSTRATION DATA ONLY)")
    try:
        stats = seed_catalog()
    except Exception as exc:
        print(f"ERROR: Seeding failed ({exc.__class__.__name__}).", file=sys.stderr)
        return 1
    finally:
        dispose_engine()

    print("Seeding complete:")
    for key, val in stats.items():
        print(f"  {key}: {val}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
