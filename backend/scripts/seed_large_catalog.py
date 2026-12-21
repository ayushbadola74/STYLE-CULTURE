"""
Idempotent large-scale catalog seeder for STYLE CULTURE (1,020+ unique demonstration products).

IMPORTANT DATA HONESTY NOTICE:
- Every record seeded by this script is GENERATED DEMONSTRATION CATALOG DATA (`is_demo = True`).
- Brand names are original fictional studio labels — not real supplier relationships.
- Prices, ratings, and stock counts are illustrative sample values, NOT live inventory or delivery promises.
- Existing production records (including SC-DEMO-001..030, users, orders, and existing categories)
  are NEVER deleted, truncated, or overwritten.
- All image URLs were HTTP-verified (HTTP 200, image/*) against Unsplash before inclusion.

Usage (from repository root):
    python backend/scripts/seed_large_catalog.py
"""

from __future__ import annotations

import hashlib
import sys
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
from typing import Any, Dict, List, Tuple

_BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

from sqlalchemy import func, select
from sqlalchemy.exc import SQLAlchemyError

from app.core.config import get_settings
from app.db.session import dispose_engine, get_session_factory
from app.models.catalog import Category, Inventory, Product, ProductImage
from app.models.marketplace import (
    Brand,
    Collection,
    CollectionProduct,
    HomepageSection,
    ProductVariant,
)
from app.models.order import DeliveryHub

DEMO_DISCLAIMER = (
    "Generated demonstration catalog record for STYLE CULTURE marketplace testing. "
    "Not verified supplier stock, authentic brand merchandise, or a delivery guarantee."
)

# HTTP-200 verified category-matched Unsplash fashion image pools
IMAGE_POOLS: Dict[str, List[str]] = {
    "shirts": [
        "https://images.unsplash.com/photo-1596755094514-f87e34085b2c?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1607345366928-199ea26cfe3e?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1598033129183-c4f50c736f10?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1603252109303-2751441dd157?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1589310243389-96a5483213a8?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1563630423918-b58f07336ac9?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1620012253295-c15cc3e65df4?q=80&w=800&auto=format&fit=crop",
    ],
    "tshirts": [
        "https://images.unsplash.com/photo-1521572267360-ee0c2909d518?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1583743814966-8936f5b7be1a?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1576566588028-4147f3842f27?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1503341504253-dff4815485f1?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1562157873-818bc0726f68?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1581655353564-df123a1eb820?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1529374255404-311a2a4f1fd9?q=80&w=800&auto=format&fit=crop",
    ],
    "jeans_trousers": [
        "https://images.unsplash.com/photo-1542272604-787c3835535d?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1506629082955-511b1aa562c8?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1624378439575-d8705ad7ae80?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1517445312882-bc9910d016b7?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1594633312681-425c7b97ccd1?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1541099649105-f69ad21f3246?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1473966968600-fa801b869a1a?q=80&w=800&auto=format&fit=crop",
    ],
    "women_tops_dresses": [
        "https://images.unsplash.com/photo-1564257631407-4deb1f99d992?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1434389677669-e08b4cac3105?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1509631179647-0177331693ae?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1483985988355-763728e1935b?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1572804013309-59a88b7e92f1?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1595777457583-95e059d581b8?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1539008835657-9e8e9680c956?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1585487000160-6ebcfceb0d03?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1496747611176-843222e1e57c?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1515372039744-b8f02a3ae446?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1533836683024-78f6568c4ce1?q=80&w=800&auto=format&fit=crop",
    ],
    "jackets_winter": [
        "https://images.unsplash.com/photo-1548883354-7622d03aca27?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1551028719-00167b16eac5?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1507679799987-c73779587ccf?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1620799140408-edc6dcb6d633?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1556905055-8f358a7a47b2?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1576995853123-5a10305d93c0?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1591047139829-d91aecb6caea?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1544923246-77307dd654cb?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1539533018447-63fcce2678e3?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1578587018452-892bacefd3f2?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1512436991641-6745cdb1723f?q=80&w=800&auto=format&fit=crop",
    ],
    "kids": [
        "https://images.unsplash.com/photo-1519238263530-99bdd11df2ea?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1503919545889-aef636e10ad4?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1514090458221-65bb69cf63e6?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1522771930-78848d9293e8?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1519457431-44ccd64a579b?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1471286174890-9c112ffca5b4?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1543163521-1bf539c55dd2?q=80&w=800&auto=format&fit=crop",
    ],
    "footwear": [
        "https://images.unsplash.com/photo-1560769629-975ec94e6a86?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1552346154-21d32810aba3?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1614252235316-8c857d38b5f4?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1608256246200-53e635b5b65f?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1542291026-7eec264c27ff?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1549298916-b41d501d3772?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1595950653106-6c9ebd614d3a?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1525966222134-fcfa99b8ae77?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1543163521-1bf539c55dd2?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1533867617858-e7b97e060509?q=80&w=800&auto=format&fit=crop",
    ],
    "watches": [
        "https://images.unsplash.com/photo-1524805444758-089113d48a6d?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1524592094714-0f0654e20314?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1522312346375-d1a52e2b99b3?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1523275335684-37898b6baf30?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1547996160-81dfa63595aa?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1539874754764-5a96559165b0?q=80&w=800&auto=format&fit=crop",
    ],
    "bags": [
        "https://images.unsplash.com/photo-1544816155-12df9643f363?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1548036328-c9fa89d128fa?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1584917865442-de89df76afd3?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1590874103328-eac38a683ce7?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1547949003-9792a18a2601?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1491637639811-60e2756cc1c7?q=80&w=800&auto=format&fit=crop",
    ],
    "jewellery": [
        "https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1630019852942-f89202989a59?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1515562141207-7a88fb7ce338?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1605100804763-247f67b3557e?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1611591437281-460bfbe1220a?q=80&w=800&auto=format&fit=crop",
    ],
    "accessories": [
        "https://images.unsplash.com/photo-1624222247344-550fb60583dc?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1511499767150-a48a237f0083?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1479064555552-3ef4979f8908?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1521369909029-2afed882baee?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1572635196237-14b3f281503f?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1627123424574-724758594e93?q=80&w=800&auto=format&fit=crop",
    ],
    "sportswear": [
        "https://images.unsplash.com/photo-1517838277536-f5f99be501cd?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1518611012118-696072aa579a?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1538805060514-97d9cc17730c?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1556821840-3a63f95609a7?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1541534741688-6078c6bfb5c5?q=80&w=800&auto=format&fit=crop",
    ],
    "ethnic": [
        "https://images.unsplash.com/photo-1610030469983-98e550d6193c?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1617627143750-d86bc21e42bb?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1594463750939-ebb28c3f7f75?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1609357605129-26f69add5d6e?q=80&w=800&auto=format&fit=crop",
    ],
    "beauty": [
        "https://images.unsplash.com/photo-1596462502278-27bfdc403348?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1541643600914-78b084683601?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1571781926291-c477ebfd024b?q=80&w=800&auto=format&fit=crop",
        "https://images.unsplash.com/photo-1592945403244-b3fbafd7f539?q=80&w=800&auto=format&fit=crop",
    ],
}

# Strictly fictional studio brands (never claiming affiliation with real-world trademarks)
STUDIO_BRANDS: List[Tuple[str, str, str]] = [
    ("Atelier Loom", "atelier-loom", "Minimalist tailored essentials (demo studio label)."),
    ("Kora & Co.", "kora-and-co", "Contemporary smart casuals and resort shirts (demo studio label)."),
    ("Solstice Thread", "solstice-thread", "Fluid womenswear and everyday dresses (demo studio label)."),
    ("Nordic Weft", "nordic-weft", "Heavyweight knitwear and winter outerwear (demo studio label)."),
    ("Veda Heritage", "veda-heritage", "Modern Indian ethnic silhouettes and festive drapes (demo studio label)."),
    ("Strata Footwear", "strata-footwear", "Clean court sneakers, loafers, and boots (demo studio label)."),
    ("Chrono Atelier", "chrono-atelier", "Understated analog and chronograph watches (demo studio label)."),
    ("Marrow Carry", "marrow-carry", "Structured totes, backpacks, and travel goods (demo studio label)."),
    ("Aura Metal", "aura-metal", "Sculptural everyday jewellery pieces (demo studio label)."),
    ("Kinetix Motion", "kinetix-motion", "Breathable gymwear and active essentials (demo studio label)."),
    ("Bespoke Junior", "bespoke-junior", "Comfortable everyday apparel for kids (demo studio label)."),
    ("Verve Studio", "verve-studio", "Relaxed denim, utility cargos, and streetwear (demo studio label)."),
    ("Meridian Accents", "meridian-accents", "Belts, eyewear, caps, and leather goods (demo studio label)."),
    ("Serein Beauty", "serein-beauty", "Illustrative fragrance and skincare lifestyle entries (demo label)."),
]

# 12 top-level departments (parent categories)
PARENT_CATEGORIES: List[Tuple[str, str, str]] = [
    ("Men's Clothing", "mens-clothing", "Tailored shirts, tees, denim, chinos, and polos."),
    ("Women's Clothing", "womens-clothing", "Dresses, tops, jeans, trousers, and co-ord sets."),
    ("Kids' Clothing", "kids-clothing", "Comfortable everyday tops, sets, and layering for kids."),
    ("Footwear", "footwear", "Sneakers, formal loafers, Chelsea boots, and flats."),
    ("Watches", "watches", "Minimal analog, mesh, and chronograph timepieces."),
    ("Bags & Backpacks", "bags-backpacks", "Daily backpacks, leather totes, and crossbody bags."),
    ("Jewellery", "jewellery", "Minimal necklaces, hoops, rings, and bracelets."),
    ("Accessories", "accessories", "Sunglasses, belts, wallets, caps, and scarves."),
    ("Sportswear & Activewear", "sportswear-activewear", "Training tees, joggers, leggings, and running layers."),
    ("Ethnic & Traditional Wear", "ethnic-traditional", "Kurtas, festive sarees, and coordinated ethnic sets."),
    ("Winter Wear", "winter-wear", "Layering jackets, coats, hoodies, and knit sweaters."),
    ("Beauty & Lifestyle", "beauty-lifestyle", "Botanical fragrances and skincare lifestyle essentials (demo)."),
]

# Subcategories: (slug, name, parent_slug, count, img_pool, gender, price_min, price_max, nouns, fabrics, styles, occasions, sizes, brands)
SUBCATEGORY_SPECS: List[Dict[str, Any]] = [
    # Men's Clothing (150)
    {"slug": "mens-shirts", "name": "Men's Shirts", "parent": "mens-clothing", "count": 40, "pool": "shirts", "gender": "Men", "price": (899, 2699), "nouns": ["Oxford Shirt", "Linen Shirt", "Poplin Shirt", "Cuban Collar Shirt", "Flannel Overshirt"], "fabrics": ["100% Cotton", "Cotton Linen Blend", "Brushed Flannel", "Organic Poplin"], "styles": ["Smart Casual", "Minimal", "Old Money", "Formal"], "occasions": [["Office", "Dinner"], ["Dinner", "Date"], ["College", "Casual"], ["Interview", "Formal"]], "sizes": ["S", "M", "L", "XL", "XXL"], "brands": ["atelier-loom", "kora-and-co", "verve-studio"]},
    {"slug": "mens-tshirts", "name": "Men's T-Shirts", "parent": "mens-clothing", "count": 35, "pool": "tshirts", "gender": "Men", "price": (449, 1299), "nouns": ["Oversized Tee", "Heavyweight Crew Tee", "Supima Pocket Tee", "Boxy Graphic Tee", "Henley Tee"], "fabrics": ["240 GSM Cotton", "Combed Cotton", "Organic Jersey", "Slub Cotton"], "styles": ["Streetwear", "Casual", "Minimal"], "occasions": [["College", "Everyday"], ["Casual", "Travel"], ["Everyday", "Casual"]], "sizes": ["S", "M", "L", "XL"], "brands": ["verve-studio", "kora-and-co", "atelier-loom"]},
    {"slug": "mens-jeans", "name": "Men's Jeans", "parent": "mens-clothing", "count": 25, "pool": "jeans_trousers", "gender": "Men", "price": (1199, 2999), "nouns": ["Straight Fit Jeans", "Relaxed Tapered Denim", "Selvedge Slim Jeans", "Carpenter Denim"], "fabrics": ["12 oz Cotton Denim", "Stretch Indigo Denim", "Rigid Washed Denim"], "styles": ["Casual", "Smart Casual", "Streetwear"], "occasions": [["College", "Everyday"], ["Dinner", "Date"], ["Travel", "Casual"]], "sizes": ["30", "32", "34", "36", "38"], "brands": ["verve-studio", "kora-and-co"]},
    {"slug": "mens-trousers", "name": "Men's Trousers", "parent": "mens-clothing", "count": 25, "pool": "jeans_trousers", "gender": "Men", "price": (1099, 2899), "nouns": ["Pleated Trousers", "Slim Chinos", "Wide-Leg Cargo Pants", "Tailored Linen Trousers"], "fabrics": ["Cotton Twill", "Wool Blend", "Linen Blend", "Ripstop Cotton"], "styles": ["Formal", "Old Money", "Minimal", "Streetwear"], "occasions": [["Office", "Interview"], ["Dinner", "Formal"], ["College", "Casual"]], "sizes": ["30", "32", "34", "36"], "brands": ["atelier-loom", "kora-and-co", "verve-studio"]},
    {"slug": "mens-polos", "name": "Men's Polo Shirts", "parent": "mens-clothing", "count": 25, "pool": "tshirts", "gender": "Men", "price": (799, 1999), "nouns": ["Pique Polo", "Ribbed Knit Polo", "Zip-Collar Polo", "Tipped Collar Polo"], "fabrics": ["Cotton Pique", "Mercerized Knit", "Breathable Terry"], "styles": ["Old Money", "Smart Casual", "Minimal"], "occasions": [["Dinner", "Date"], ["Office", "Casual"], ["Travel", "Dinner"]], "sizes": ["S", "M", "L", "XL"], "brands": ["atelier-loom", "kora-and-co"]},
    # Women's Clothing (160)
    {"slug": "womens-dresses", "name": "Women's Dresses", "parent": "womens-clothing", "count": 45, "pool": "women_tops_dresses", "gender": "Women", "price": (1199, 3999), "nouns": ["Midi Wrap Dress", "Satin Slip Dress", "Pleated A-Line Dress", "Linen Shirt Dress", "Ruched Evening Dress"], "fabrics": ["Viscose Satin", "Cotton Linen", "Fluid Crepe", "Cotton Poplin"], "styles": ["Minimal", "Party", "Smart Casual", "Old Money"], "occasions": [["Party", "Dinner"], ["Date", "Dinner"], ["Wedding", "Party"], ["Travel", "Casual"]], "sizes": ["XS", "S", "M", "L", "XL"], "brands": ["solstice-thread", "atelier-loom"]},
    {"slug": "womens-tops", "name": "Women's Tops & Blouses", "parent": "womens-clothing", "count": 40, "pool": "women_tops_dresses", "gender": "Women", "price": (699, 2199), "nouns": ["Silk-Blend Blouse", "Ribbed Tank Top", "Poplin Peplum Top", "Cropped Knit Top", "Draped Halter Top"], "fabrics": ["Modal Blend", "Cotton Poplin", "Silk Viscose", "Fine Rib Knit"], "styles": ["Minimal", "Smart Casual", "Trendy", "Formal"], "occasions": [["Office", "Dinner"], ["Date", "Party"], ["College", "Casual"]], "sizes": ["XS", "S", "M", "L", "XL"], "brands": ["solstice-thread", "kora-and-co"]},
    {"slug": "womens-jeans", "name": "Women's Jeans", "parent": "womens-clothing", "count": 25, "pool": "jeans_trousers", "gender": "Women", "price": (1299, 2999), "nouns": ["High-Rise Straight Jeans", "Wide-Leg Ecru Denim", "Mom Fit Jeans", "Flared Vintage Denim"], "fabrics": ["Comfort Stretch Denim", "Rigid Cotton Denim", "Eco-Washed Denim"], "styles": ["Minimal", "Casual", "Streetwear"], "occasions": [["College", "Everyday"], ["Date", "Casual"], ["Travel", "Everyday"]], "sizes": ["26", "28", "30", "32", "34"], "brands": ["solstice-thread", "verve-studio"]},
    {"slug": "womens-trousers", "name": "Women's Trousers", "parent": "womens-clothing", "count": 25, "pool": "jeans_trousers", "gender": "Women", "price": (1199, 2899), "nouns": ["High-Waist Crepe Trousers", "Wide-Leg Linen Pants", "Tailored Cigarette Pants", "Utility Parachute Pants"], "fabrics": ["Fluid Crepe", "Breathable Linen", "Tailored Twill", "Nylon Blend"], "styles": ["Formal", "Minimal", "Smart Casual"], "occasions": [["Office", "Interview"], ["Dinner", "Formal"], ["Travel", "Casual"]], "sizes": ["26", "28", "30", "32"], "brands": ["solstice-thread", "atelier-loom"]},
    {"slug": "womens-co-ords", "name": "Women's Co-ord Sets", "parent": "womens-clothing", "count": 25, "pool": "women_tops_dresses", "gender": "Women", "price": (1599, 4199), "nouns": ["Linen Shirt Co-ord", "Pleated Lounge Set", "Tailored Vest Co-ord", "Knit Two-Piece Set"], "fabrics": ["Linen Viscose", "Brushed Cotton", "Crepe Suiting", "Fine Gauge Knit"], "styles": ["Trendy", "Minimal", "Old Money"], "occasions": [["Travel", "Dinner"], ["Party", "Date"], ["Casual", "Everyday"]], "sizes": ["XS", "S", "M", "L"], "brands": ["solstice-thread", "atelier-loom"]},
    # Kids' Clothing (75)
    {"slug": "kids-tops-tees", "name": "Kids' Tops & Tees", "parent": "kids-clothing", "count": 25, "pool": "kids", "gender": "Kids", "price": (349, 999), "nouns": ["Cotton Graphic Tee", "Striped Polo Tee", "Soft Ribbed Top", "Everyday Play Shirt"], "fabrics": ["100% Soft Cotton", "Organic Jersey", "Breathable Pique"], "styles": ["Casual", "Everyday", "Trendy"], "occasions": [["Everyday", "Casual"], ["Travel", "Party"], ["College", "Everyday"]], "sizes": ["2-4Y", "4-6Y", "6-8Y", "8-10Y", "10-12Y"], "brands": ["bespoke-junior"]},
    {"slug": "kids-dresses-sets", "name": "Kids' Dresses & Sets", "parent": "kids-clothing", "count": 25, "pool": "kids", "gender": "Kids", "price": (599, 1799), "nouns": ["Twirl Cotton Dress", "Dungaree Play Set", "Festive Coord Set", "Denim Overall Set"], "fabrics": ["Combed Cotton", "Soft Denim", "Muslin Cotton"], "styles": ["Casual", "Festive", "Trendy"], "occasions": [["Party", "Everyday"], ["Wedding", "Festival"], ["Travel", "Casual"]], "sizes": ["2-4Y", "4-6Y", "6-8Y", "8-10Y"], "brands": ["bespoke-junior"]},
    {"slug": "kids-outerwear", "name": "Kids' Jackets & Hoodies", "parent": "kids-clothing", "count": 25, "pool": "kids", "gender": "Kids", "price": (799, 1999), "nouns": ["Fleece Zip Hoodie", "Padded Play Jacket", "Varsity Sweatshirt", "Denim Chore Jacket"], "fabrics": ["Brushed Fleece", "Quilted Polyester", "Cotton Twill"], "styles": ["Casual", "Streetwear", "Sporty"], "occasions": [["Travel", "Everyday"], ["Casual", "Party"]], "sizes": ["2-4Y", "4-6Y", "6-8Y", "8-10Y", "10-12Y"], "brands": ["bespoke-junior", "nordic-weft"]},
    # Footwear (105)
    {"slug": "mens-sneakers", "name": "Sneakers & Trainers", "parent": "footwear", "count": 40, "pool": "footwear", "gender": "Unisex", "price": (1299, 4499), "nouns": ["Low-Top Court Sneaker", "Retro Suede Trainer", "Chunky Runner Sneaker", "Canvas Skate Shoe"], "fabrics": ["Vegan Leather & Rubber", "Suede Mesh", "Breathable Canvas"], "styles": ["Streetwear", "Smart Casual", "Sporty", "Minimal"], "occasions": [["College", "Everyday"], ["Casual", "Travel"], ["Dinner", "Date"]], "sizes": ["UK 6", "UK 7", "UK 8", "UK 9", "UK 10", "UK 11"], "brands": ["strata-footwear", "kinetix-motion"]},
    {"slug": "formal-loafers-boots", "name": "Formal Shoes & Boots", "parent": "footwear", "count": 35, "pool": "footwear", "gender": "Men", "price": (1999, 5499), "nouns": ["Penny Loafer", "Suede Chelsea Boot", "Leather Derby Shoe", "Monk Strap Dress Shoe"], "fabrics": ["Full-Grain Leather", "Italian-Style Suede", "Polished Leather"], "styles": ["Formal", "Old Money", "Minimal"], "occasions": [["Office", "Interview"], ["Wedding", "Formal"], ["Dinner", "Party"]], "sizes": ["UK 7", "UK 8", "UK 9", "UK 10", "UK 11"], "brands": ["strata-footwear", "atelier-loom"]},
    {"slug": "womens-footwear", "name": "Women's Flats & Heels", "parent": "footwear", "count": 30, "pool": "footwear", "gender": "Women", "price": (1099, 3999), "nouns": ["Strappy Block Heel", "Minimal Mule", "Pointed Ballet Flat", "Kitten Heel Slingback"], "fabrics": ["Smooth Vegan Leather", "Suede Finish", "Metallic PU"], "styles": ["Minimal", "Party", "Formal", "Smart Casual"], "occasions": [["Party", "Wedding"], ["Office", "Dinner"], ["Date", "Casual"]], "sizes": ["UK 4", "UK 5", "UK 6", "UK 7", "UK 8"], "brands": ["strata-footwear", "solstice-thread"]},
    # Watches (60)
    {"slug": "analog-watches", "name": "Minimal Analog Watches", "parent": "watches", "count": 30, "pool": "watches", "gender": "Unisex", "price": (1299, 5999), "nouns": ["Slim Mesh Watch", "Sunburst Dial Watch", "Leather Strap Classic", "Roman Index Watch"], "fabrics": ["316L Steel Case", "Mineral Crystal", "Genuine Leather Strap"], "styles": ["Minimal", "Old Money", "Formal"], "occasions": [["Office", "Dinner"], ["Date", "Formal"], ["Everyday", "Wedding"]], "sizes": ["38mm", "40mm", "42mm"], "brands": ["chrono-atelier"]},
    {"slug": "chronograph-watches", "name": "Chronograph Watches", "parent": "watches", "count": 30, "pool": "watches", "gender": "Unisex", "price": (2199, 7999), "nouns": ["Tri-Dial Chronograph", "Tachymeter Steel Watch", "Matte Sport Chrono", "Heritage Field Watch"], "fabrics": ["Brushed Steel", "Sapphire-Coated Glass", "Silicone or Steel Strap"], "styles": ["Smart Casual", "Sporty", "Formal"], "occasions": [["Office", "Travel"], ["Dinner", "Party"], ["Everyday", "Date"]], "sizes": ["40mm", "42mm", "44mm"], "brands": ["chrono-atelier"]},
    # Bags & Backpacks (75)
    {"slug": "backpacks", "name": "Backpacks", "parent": "bags-backpacks", "count": 25, "pool": "bags", "gender": "Unisex", "price": (1199, 3999), "nouns": ["Commuter Laptop Backpack", "Roll-Top Canvas Pack", "Minimal Leather Pack", "Weekend Travel Backpack"], "fabrics": ["Water-Resistant Nylon", "Waxed Canvas", "Grained Vegan Leather"], "styles": ["Minimal", "Streetwear", "Smart Casual"], "occasions": [["College", "Office"], ["Travel", "Everyday"]], "sizes": ["18L", "22L", "28L"], "brands": ["marrow-carry"]},
    {"slug": "totes-handbags", "name": "Totes & Handbags", "parent": "bags-backpacks", "count": 25, "pool": "bags", "gender": "Women", "price": (999, 3899), "nouns": ["Structured Work Tote", "Slouchy Hobo Bag", "Canvas Market Tote", "Top-Handle Satchel"], "fabrics": ["Pebbled Leatherette", "Heavy Cotton Canvas", "Suede Trim"], "styles": ["Minimal", "Formal", "Old Money"], "occasions": [["Office", "Travel"], ["Dinner", "Date"], ["Everyday", "College"]], "sizes": ["ONE SIZE", "LARGE"], "brands": ["marrow-carry", "solstice-thread"]},
    {"slug": "crossbody-bags", "name": "Crossbody & Sling Bags", "parent": "bags-backpacks", "count": 25, "pool": "bags", "gender": "Unisex", "price": (799, 2799), "nouns": ["Minimal Crossbody Bag", "Utility Chest Sling", "Quilted Shoulder Bag", "Compact Camera Bag"], "fabrics": ["Ripstop Shell", "Smooth Leatherette", "Matte PU"], "styles": ["Streetwear", "Trendy", "Minimal"], "occasions": [["Travel", "Casual"], ["Party", "Date"], ["College", "Everyday"]], "sizes": ["ONE SIZE"], "brands": ["marrow-carry", "meridian-accents"]},
    # Jewellery (65)
    {"slug": "necklaces-pendants", "name": "Necklaces & Pendants", "parent": "jewellery", "count": 25, "pool": "jewellery", "gender": "Women", "price": (599, 3499), "nouns": ["Layered Snake Chain", "Pearl Pendant Necklace", "Coin Medallion Chain", "Sculpted Bar Pendant"], "fabrics": ["18K Gold-Tone Plated Brass", "Freshwater-Style Pearl", "Recycled Steel"], "styles": ["Minimal", "Party", "Old Money"], "occasions": [["Dinner", "Date"], ["Wedding", "Party"], ["Everyday", "Office"]], "sizes": ["16 in", "18 in", "20 in"], "brands": ["aura-metal"]},
    {"slug": "earrings", "name": "Earrings & Hoops", "parent": "jewellery", "count": 20, "pool": "jewellery", "gender": "Women", "price": (449, 2199), "nouns": ["Chunky Gold Hoops", "Drop Pearl Earrings", "Twisted Huggie Hoops", "Minimal Stud Set"], "fabrics": ["Hypoallergenic Steel", "Gold-Plated Alloy", "Enamel Accent"], "styles": ["Minimal", "Trendy", "Party"], "occasions": [["Everyday", "Office"], ["Party", "Wedding"], ["Date", "Dinner"]], "sizes": ["ONE SIZE"], "brands": ["aura-metal"]},
    {"slug": "rings-bracelets", "name": "Rings & Bracelets", "parent": "jewellery", "count": 20, "pool": "jewellery", "gender": "Unisex", "price": (499, 2499), "nouns": ["Signet Band Ring", "Cuff Bangle Bracelet", "Curb Link Bracelet", "Stacked Midi Ring Set"], "fabrics": ["316L Stainless Steel", "Rhodium-Plated Brass", "Matte Titanium Finish"], "styles": ["Minimal", "Streetwear", "Old Money"], "occasions": [["Everyday", "Casual"], ["Dinner", "Party"], ["Wedding", "Date"]], "sizes": ["ONE SIZE", "S/M", "M/L"], "brands": ["aura-metal"]},
    # Accessories (60)
    {"slug": "sunglasses", "name": "Sunglasses & Eyewear", "parent": "accessories", "count": 20, "pool": "accessories", "gender": "Unisex", "price": (599, 2299), "nouns": ["Rectangle Retro Shades", "Polarized Aviators", "Tortoise Round Frames", "Slim Wayfarer Shades"], "fabrics": ["Acetate Frame UV400", "Lightweight Alloy", "Polarized Lens"], "styles": ["Trendy", "Smart Casual", "Minimal"], "occasions": [["Travel", "Casual"], ["College", "Everyday"], ["Date", "Travel"]], "sizes": ["ONE SIZE"], "brands": ["meridian-accents"]},
    {"slug": "belts-wallets", "name": "Belts & Wallets", "parent": "accessories", "count": 20, "pool": "accessories", "gender": "Men", "price": (499, 1999), "nouns": ["Reversible Dress Belt", "Braided Casual Belt", "RFID Bifold Wallet", "Slim Cardholder"], "fabrics": ["Full-Grain Leatherette", "Woven Elastic", "Pebbled Leather"], "styles": ["Formal", "Minimal", "Smart Casual"], "occasions": [["Office", "Interview"], ["Everyday", "Travel"], ["Wedding", "Formal"]], "sizes": ["30", "32", "34", "36", "ONE SIZE"], "brands": ["meridian-accents", "atelier-loom"]},
    {"slug": "caps-scarves", "name": "Caps & Scarves", "parent": "accessories", "count": 20, "pool": "accessories", "gender": "Unisex", "price": (399, 1699), "nouns": ["Washed Baseball Cap", "Ribbed Wool Beanie", "Printed Silk-Style Scarf", "Cashmere-Touch Muffler"], "fabrics": ["Cotton Twill", "Merino Blend", "Modal Viscose"], "styles": ["Casual", "Streetwear", "Old Money"], "occasions": [["Travel", "Casual"], ["College", "Everyday"]], "sizes": ["ONE SIZE"], "brands": ["meridian-accents", "nordic-weft"]},
    # Sportswear & Activewear (80)
    {"slug": "training-tops", "name": "Training Tops & Tees", "parent": "sportswear-activewear", "count": 30, "pool": "sportswear", "gender": "Unisex", "price": (599, 1699), "nouns": ["Dry-Fit Training Tee", "Seamless Compression Top", "Racerback Gym Tank", "Mesh Performance Tee"], "fabrics": ["Moisture-Wicking Poly", "4-Way Stretch Knit", "Recycled Mesh"], "styles": ["Sporty", "Casual"], "occasions": [["Everyday", "Travel"], ["Casual", "Everyday"]], "sizes": ["XS", "S", "M", "L", "XL"], "brands": ["kinetix-motion"]},
    {"slug": "joggers-leggings", "name": "Joggers & Leggings", "parent": "sportswear-activewear", "count": 30, "pool": "sportswear", "gender": "Unisex", "price": (799, 2299), "nouns": ["Tapered Track Jogger", "High-Rise Sculpt Legging", "Terry Sweatpants", "Running Shorts"], "fabrics": ["Brushed Tech Fleece", "Nylon Elastane", "Cotton French Terry"], "styles": ["Sporty", "Streetwear", "Casual"], "occasions": [["Everyday", "Travel"], ["Casual", "College"]], "sizes": ["XS", "S", "M", "L", "XL"], "brands": ["kinetix-motion"]},
    {"slug": "running-layers", "name": "Activewear Layers", "parent": "sportswear-activewear", "count": 20, "pool": "sportswear", "gender": "Unisex", "price": (1199, 2999), "nouns": ["Lightweight Windbreaker", "Half-Zip Run Pullover", "Zip-Up Track Jacket", "Seamless Training Hoodie"], "fabrics": ["DWR Ripstop Shell", "Thermal Knit", "Stretch Tricot"], "styles": ["Sporty", "Streetwear"], "occasions": [["Travel", "Everyday"], ["Casual", "Travel"]], "sizes": ["S", "M", "L", "XL"], "brands": ["kinetix-motion"]},
    # Ethnic & Traditional Wear (90)
    {"slug": "kurtas", "name": "Kurtas & Tunics", "parent": "ethnic-traditional", "count": 35, "pool": "ethnic", "gender": "Unisex", "price": (999, 3499), "nouns": ["Embroidered Straight Kurta", "Handloom Cotton Kurta", "Chikankari Kurta", "Mandarin Collar Kurta"], "fabrics": ["Breathable Cotton", "Chanderi Blend", "Silk Viscose", "Linen Slub"], "styles": ["Ethnic", "Festive", "Minimal"], "occasions": [["Festival", "Wedding"], ["Dinner", "Party"], ["Everyday", "Office"]], "sizes": ["XS", "S", "M", "L", "XL", "XXL"], "brands": ["veda-heritage"]},
    {"slug": "sarees", "name": "Sarees & Drapes", "parent": "ethnic-traditional", "count": 30, "pool": "ethnic", "gender": "Women", "price": (1599, 6999), "nouns": ["Organza Floral Saree", "Banarasi-Style Silk Saree", "Handwoven Linen Saree", "Pre-Draped Satin Saree"], "fabrics": ["Pure Organza", "Art Silk Blend", "Handloom Linen", "Fluid Georgette"], "styles": ["Ethnic", "Wedding", "Formal"], "occasions": [["Wedding", "Festival"], ["Party", "Dinner"]], "sizes": ["ONE SIZE"], "brands": ["veda-heritage"]},
    {"slug": "festive-sets", "name": "Festive Kurta & Ethnic Sets", "parent": "ethnic-traditional", "count": 25, "pool": "ethnic", "gender": "Unisex", "price": (1799, 6499), "nouns": ["Kurta Palazzo Set", "Nehru Jacket Kurta Set", "Anarkali Dupatta Set", "Festive Three-Piece Set"], "fabrics": ["Silk Blend", "Raw Cotton Silk", "Embroidered Georgette"], "styles": ["Ethnic", "Wedding", "Party"], "occasions": [["Wedding", "Festival"], ["Party", "Dinner"]], "sizes": ["XS", "S", "M", "L", "XL"], "brands": ["veda-heritage"]},
    # Winter Wear (100)
    {"slug": "jackets-coats", "name": "Jackets & Coats", "parent": "winter-wear", "count": 40, "pool": "jackets_winter", "gender": "Unisex", "price": (1999, 5999), "nouns": ["Quilted Puffer Jacket", "Wool-Blend Overcoat", "Faux Leather Biker Jacket", "Tailored Trench Coat", "Utility Bomber Jacket"], "fabrics": ["Recycled Puffer Fill", "Melton Wool Blend", "Smooth Faux Leather", "Water-Repellent Gabardine"], "styles": ["Streetwear", "Old Money", "Formal", "Smart Casual"], "occasions": [["Travel", "Dinner"], ["Party", "Date"], ["Office", "Formal"]], "sizes": ["S", "M", "L", "XL", "XXL"], "brands": ["nordic-weft", "atelier-loom", "verve-studio"]},
    {"slug": "hoodies-sweatshirts", "name": "Hoodies & Sweatshirts", "parent": "winter-wear", "count": 30, "pool": "jackets_winter", "gender": "Unisex", "price": (1099, 2699), "nouns": ["Oversized Fleece Hoodie", "Quarter-Zip Sweatshirt", "Heavyweight Crew Sweatshirt", "Boxy Zip Hoodie"], "fabrics": ["380 GSM Brushed Fleece", "Organic Loopback Terry", "Heavy Cotton Blend"], "styles": ["Streetwear", "Casual", "Sporty"], "occasions": [["College", "Everyday"], ["Travel", "Casual"]], "sizes": ["XS", "S", "M", "L", "XL", "XXL"], "brands": ["nordic-weft", "verve-studio"]},
    {"slug": "knit-sweaters", "name": "Sweaters & Cardigans", "parent": "winter-wear", "count": 30, "pool": "jackets_winter", "gender": "Unisex", "price": (1199, 3299), "nouns": ["Cable Knit Crewneck", "Merino Turtleneck", "Button-Front Cardigan", "Ribbed V-Neck Pullover"], "fabrics": ["Lambswool Blend", "Soft Acrylic Knit", "Combed Cotton Knit"], "styles": ["Old Money", "Minimal", "Smart Casual"], "occasions": [["Office", "Dinner"], ["Date", "Travel"], ["Casual", "Everyday"]], "sizes": ["XS", "S", "M", "L", "XL"], "brands": ["nordic-weft", "atelier-loom"]},
    # Beauty & Lifestyle (55)
    {"slug": "fragrances", "name": "Fragrances & Mists", "parent": "beauty-lifestyle", "count": 30, "pool": "beauty", "gender": "Unisex", "price": (599, 2499), "nouns": ["Cedarwood Eau de Parfum", "Citrus Linen Mist", "Velvet Amber Extrait", "Fresh Vetiver Cologne"], "fabrics": ["50ml Glass Atomizer", "100ml Body Mist", "Travel Spray 15ml"], "styles": ["Minimal", "Smart Casual", "Party"], "occasions": [["Everyday", "Office"], ["Date", "Dinner"], ["Party", "Wedding"]], "sizes": ["30ml", "50ml", "100ml"], "brands": ["serein-beauty"]},
    {"slug": "skincare-essentials", "name": "Skincare & Grooming", "parent": "beauty-lifestyle", "count": 25, "pool": "beauty", "gender": "Unisex", "price": (399, 1799), "nouns": ["Hydrating Gel Moisturizer", "Vitamin C Glow Serum", "Gentle Clay Cleanser", "Botanical Lip Balm Set"], "fabrics": ["Dermatologically-Inspired Demo Formula", "Recyclable Glass Jar"], "styles": ["Minimal", "Everyday"], "occasions": [["Everyday", "Travel"]], "sizes": ["50ml", "100ml", "SET"], "brands": ["serein-beauty"]},
]

# Rich non-generic colorway & silhouette descriptors to ensure every name is distinct and realistic
COLOR_FINISHES = [
    ("Obsidian Black", "Black"),
    ("Ivory Stone", "Ivory"),
    ("Warm Sand", "Beige"),
    ("Slate Charcoal", "Charcoal"),
    ("Deep Navy", "Navy"),
    ("Sage Olive", "Olive"),
    ("Espresso Brown", "Brown"),
    ("Washed Indigo", "Blue"),
    ("Chalk White", "White"),
    ("Dusty Rose", "Pink"),
    ("Rust Terracotta", "Brown"),
    ("Forest Green", "Green"),
    ("Steel Grey", "Grey"),
    ("Burgundy Wine", "Red"),
    ("Cobalt Blue", "Blue"),
    ("Camel Tan", "Beige"),
]

EDITION_WORDS = [
    "Essential", "Tailored", "Classic", "Relaxed", "Structured",
    "Modern", "Heritage", "Signature", "Edition", "Everyday",
    "Textured", "Refined", "Studio", "Artisan", "Lightweight",
    "Premium", "Minimal", "Soft-Touch", "Architectural", "Capsule",
]

COLLECTIONS_SPEC = [
    ("New Arrivals", "new-arrivals", "Freshly cataloged demonstration arrivals across all departments.", 1, True, "https://images.unsplash.com/photo-1490481651871-ab68de25d43d?q=80&w=1200&auto=format&fit=crop"),
    ("Trending Now", "trending-now", "High-interest silhouettes across streetwear, minimal, and ethnic wear.", 2, True, "https://images.unsplash.com/photo-1509631179647-0177331693ae?q=80&w=1200&auto=format&fit=crop"),
    ("Summer Essentials", "summer-essentials", "Breathable linen shirts, cotton tees, dresses, and resort eyewear.", 3, True, "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?q=80&w=1200&auto=format&fit=crop"),
    ("Ethnic & Festive Edit", "ethnic-festive-edit", "Kurtas, sarees, and coordinated festive sets for weddings and celebrations.", 4, True, "https://images.unsplash.com/photo-1610030469983-98e550d6193c?q=80&w=1200&auto=format&fit=crop"),
    ("Streetwear Archive", "streetwear-archive", "Oversized tees, cargos, chunky sneakers, hoodies, and utility bags.", 5, True, "https://images.unsplash.com/photo-1521572267360-ee0c2909d518?q=80&w=1200&auto=format&fit=crop"),
    ("Winter Layering", "winter-layering", "Overcoats, puffer jackets, knit sweaters, and brushed fleece hoodies.", 6, True, "https://images.unsplash.com/photo-1548883354-7622d03aca27?q=80&w=1200&auto=format&fit=crop"),
    ("Office & Tailoring", "office-tailoring", "Crisp shirts, pleated trousers, structured totes, and dress watches.", 7, False, "https://images.unsplash.com/photo-1507679799987-c73779587ccf?q=80&w=1200&auto=format&fit=crop"),
    ("Activewear Lab", "activewear-lab", "Performance tops, joggers, leggings, and lightweight running layers.", 8, False, "https://images.unsplash.com/photo-1517838277536-f5f99be501cd?q=80&w=1200&auto=format&fit=crop"),
    ("Budget Finds Under ₹1,500", "budget-finds", "Smart wardrobe picks priced under ₹1,500 (demo catalog prices).", 9, True, "https://images.unsplash.com/photo-1434389677669-e08b4cac3105?q=80&w=1200&auto=format&fit=crop"),
    ("Old Money Capsule", "old-money-capsule", "Timeless knitwear, loafers, analog watches, and understated tones.", 10, True, "https://images.unsplash.com/photo-1620799140408-edc6dcb6d633?q=80&w=1200&auto=format&fit=crop"),
]

HOMEPAGE_SECTIONS_SPEC = [
    ("editorial-banner", "The 1,000+ Piece Editorial Catalog", "Generated Demo Marketplace", "banner", None, "https://images.unsplash.com/photo-1483985988355-763728e1935b?q=80&w=1600&auto=format&fit=crop", "Explore Full Catalog", "catalog", 1, 8),
    ("featured-collections", "Featured Collections", "Curated From PostgreSQL", "featured_collections", None, None, "Browse All Collections", "explore", 2, 8),
    ("new-arrivals", "New Arrivals", "Latest Catalog Additions", "new_arrivals", None, None, "View All Products", "catalog", 3, 8),
    ("trending", "Trending Now", "Popular Across Departments", "trending", None, None, "Shop Trending", "catalog", 4, 8),
    ("best-sellers", "Best Sellers", "Top-Rated Essentials", "best_sellers", None, None, "Explore Best Sellers", "catalog", 5, 8),
    ("recommended", "Recommended For You", "Editorial Picks", "recommended", None, None, "Discover More", "catalog", 6, 8),
]


def _round_price(val: float) -> Decimal:
    # Realistic INR price ending in 49 or 99
    rounded = max(199, int(round(val / 50.0)) * 50 - 1)
    return Decimal(str(rounded)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _deterministic_int(seed_text: str, mod: int) -> int:
    digest = hashlib.blake2b(seed_text.encode("utf-8"), digest_size=8).digest()
    return int.from_bytes(digest, "big") % mod


def seed_large_catalog(session_factory=None) -> Dict[str, int]:
    if session_factory is None:
        settings = get_settings()
        if not settings.is_database_configured:
            raise RuntimeError("DATABASE_URL is not configured.")
        session_factory = get_session_factory()
        if session_factory is None:
            raise RuntimeError("Database session factory could not be initialized.")

    stats = {
        "brands_created": 0,
        "categories_created": 0,
        "products_created": 0,
        "products_skipped": 0,
        "images_created": 0,
        "variants_created": 0,
        "inventory_created": 0,
        "collections_created": 0,
        "collection_links_created": 0,
        "homepage_sections_created": 0,
    }

    with session_factory() as db:
        try:
            # 1. Ensure Demo Delivery Hub exists (reuse DEMO-HUB-01)
            hub = db.scalar(select(DeliveryHub).where(DeliveryHub.code == "DEMO-HUB-01"))
            if hub is None:
                hub = DeliveryHub(
                    code="DEMO-HUB-01",
                    name="STYLE CULTURE Demo Hub (Sample Data)",
                    city="New Delhi",
                    state="Delhi",
                    pincode="110001",
                    address="Sample demonstration hub record — not a live fulfillment center.",
                    is_active=True,
                )
                db.add(hub)
                db.flush()

            # 2. Upsert-if-missing Fictional Brands
            brand_map: Dict[str, Brand] = {}
            for name, slug, desc in STUDIO_BRANDS:
                existing = db.scalar(
                    select(Brand).where(
                        (func.lower(Brand.slug) == slug) | (func.lower(Brand.name) == name.lower())
                    )
                )
                if existing is None:
                    existing = Brand(name=name, slug=slug, description=desc, is_active=True)
                    db.add(existing)
                    db.flush()
                    stats["brands_created"] += 1
                brand_map[slug] = existing

            # 3. Upsert-if-missing Parent Categories
            cat_map: Dict[str, Category] = {}
            existing_all_cats = list(db.scalars(select(Category)).all())
            for c in existing_all_cats:
                cat_map[c.slug.lower()] = c

            for name, slug, desc in PARENT_CATEGORIES:
                if slug in cat_map:
                    continue
                by_name = next((c for c in existing_all_cats if c.name.lower() == name.lower()), None)
                if by_name is not None:
                    cat_map[slug] = by_name
                    continue
                cat = Category(name=name, slug=slug, description=f"{desc} (demo data)", is_active=True)
                db.add(cat)
                db.flush()
                cat_map[slug] = cat
                existing_all_cats.append(cat)
                stats["categories_created"] += 1

            # 4. Upsert-if-missing Subcategories (linked to parent_id)
            for spec in SUBCATEGORY_SPECS:
                slug = spec["slug"]
                if slug in cat_map:
                    continue
                parent = cat_map[spec["parent"]]
                cat = Category(
                    name=spec["name"],
                    slug=slug,
                    description=f"{spec['name']} under {parent.name} (demo catalog).",
                    parent_id=parent.id,
                    is_active=True,
                )
                db.add(cat)
                db.flush()
                cat_map[slug] = cat
                stats["categories_created"] += 1

            # 5. Collections (create if missing)
            coll_map: Dict[str, Collection] = {}
            for name, slug, desc, order, featured, banner in COLLECTIONS_SPEC:
                existing_coll = db.scalar(select(Collection).where(func.lower(Collection.slug) == slug))
                if existing_coll is None:
                    existing_coll = Collection(
                        name=name,
                        slug=slug,
                        description=desc,
                        banner_url=banner,
                        display_order=order,
                        is_featured=featured,
                        is_active=True,
                    )
                    db.add(existing_coll)
                    db.flush()
                    stats["collections_created"] += 1
                coll_map[slug] = existing_coll

            # 6. Preload existing SKUs for fast idempotency check
            existing_skus = {
                s.lower() for s in db.scalars(select(Product.sku)).all()
            }
            existing_variant_skus = {
                s.lower() for s in db.scalars(select(ProductVariant.sku)).all()
            }

            # 7. Generate and insert 1,020 unique products in clean batches
            seq = 0
            used_names: set[str] = {n.lower() for n in db.scalars(select(Product.name)).all()}
            pending_collection_links: List[Tuple[int, int, int]] = []
            batch_count = 0

            for spec in SUBCATEGORY_SPECS:
                cat_obj = cat_map[spec["slug"]]
                pool = IMAGE_POOLS[spec["pool"]]
                p_min, p_max = spec["price"]
                nouns = spec["nouns"]
                fabrics = spec["fabrics"]
                styles = spec["styles"]
                occasions_opts = spec["occasions"]
                sizes_all = spec["sizes"]
                brand_slugs = spec["brands"]

                for i in range(spec["count"]):
                    seq += 1
                    sku = f"SC-CAT-{seq:04d}"
                    if sku.lower() in existing_skus:
                        stats["products_skipped"] += 1
                        continue

                    color_label, color_value = COLOR_FINISHES[(i + seq) % len(COLOR_FINISHES)]
                    edition = EDITION_WORDS[(i * 3 + seq) % len(EDITION_WORDS)]
                    noun = nouns[i % len(nouns)]
                    fabric = fabrics[(i + _deterministic_int(sku, 17)) % len(fabrics)]
                    style = styles[i % len(styles)]
                    occasions = occasions_opts[i % len(occasions_opts)]
                    brand_obj = brand_map[brand_slugs[i % len(brand_slugs)]]

                    # Guarantee globally unique realistic product name
                    candidate_name = f"{color_label} {edition} {noun}"
                    if candidate_name.lower() in used_names:
                        candidate_name = f"{color_label} {edition} {noun} No. {seq:03d}"
                    used_names.add(candidate_name.lower())

                    # Realistic selling & original pricing
                    frac = ((_deterministic_int(sku + "price", 1000)) / 999.0)
                    raw_sell = p_min + (p_max - p_min) * frac
                    selling_price = _round_price(raw_sell)
                    discount_pct_int = [0, 0, 5, 10, 10, 15, 20, 25, 30][
                        _deterministic_int(sku + "disc", 9)
                    ]
                    if discount_pct_int > 0:
                        orig_price = _round_price(float(selling_price) / (1.0 - discount_pct_int / 100.0))
                    else:
                        orig_price = selling_price

                    rating_raw = 3.8 + (_deterministic_int(sku + "rat", 13) / 10.0)
                    rating = Decimal(str(min(5.0, round(rating_raw, 2)))).quantize(Decimal("0.01"))
                    popularity = 20 + _deterministic_int(sku + "pop", 180)
                    is_trending = popularity >= 145
                    is_best_seller = float(rating) >= 4.7 and popularity >= 110
                    is_featured = popularity >= 165

                    # Choose 2 distinct verified images from the matching category pool
                    img1 = pool[i % len(pool)]
                    img2 = pool[(i + 1 + (seq % max(1, len(pool) - 1))) % len(pool)]
                    if img2 == img1 and len(pool) > 1:
                        img2 = pool[(i + 1) % len(pool)]

                    selected_sizes = (
                        sizes_all if len(sizes_all) <= 4 else sizes_all[: 3 + (i % 3)]
                    )
                    description = (
                        f"{candidate_name} crafted in {fabric.lower()} for a {style.lower()} silhouette. "
                        f"Designed for {', '.join(occasions).lower()} styling in {spec['name']}. "
                        f"{DEMO_DISCLAIMER}"
                    )
                    why_suits = (
                        f"{color_label} tone and {fabric.lower()} finish balance {', '.join(occasions).lower()} wardrobes effortlessly."
                    )

                    product = Product(
                        sku=sku,
                        external_id=f"cat_{seq:04d}",
                        name=candidate_name,
                        brand=brand_obj.name,
                        brand_id=brand_obj.id,
                        description=description,
                        specifications={
                            "Fabric / Material": fabric,
                            "Subcategory": spec["name"],
                            "Audience": spec["gender"],
                            "Original Price (INR)": str(orig_price),
                            "Colorway": color_label,
                            "Care": "Follow garment/care label instructions",
                            "Data Source": "Generated Demo Catalog",
                        },
                        category_id=cat_obj.id,
                        price=selling_price,
                        currency="INR",
                        discount_percentage=Decimal(f"{discount_pct_int}.00"),
                        color=color_value,
                        style=style,
                        gender=spec["gender"],
                        occasions=occasions,
                        sizes=selected_sizes,
                        rating=rating,
                        why_suits=why_suits,
                        affiliate_url=None,
                        is_trending=is_trending,
                        is_best_seller=is_best_seller,
                        is_featured=is_featured,
                        popularity_score=popularity,
                        is_demo=True,
                        is_active=True,
                    )
                    db.add(product)
                    db.flush()
                    existing_skus.add(sku.lower())
                    stats["products_created"] += 1

                    # Two verified images per product
                    db.add(
                        ProductImage(
                            product_id=product.id,
                            image_url=img1,
                            alt_text=f"{candidate_name} - front view (demo)",
                            is_primary=True,
                            sort_order=0,
                        )
                    )
                    stats["images_created"] += 1
                    if img2 != img1:
                        db.add(
                            ProductImage(
                                product_id=product.id,
                                image_url=img2,
                                alt_text=f"{candidate_name} - alternate style view (demo)",
                                is_primary=False,
                                sort_order=1,
                            )
                        )
                        stats["images_created"] += 1

                    # SKU-level variants (mapped cleanly to sizes)
                    first_variant = None
                    for s_idx, sz in enumerate(selected_sizes):
                        sz_token = sz.replace(" ", "").replace("/", "").upper()
                        v_sku = f"{sku}-{sz_token}"
                        if v_sku.lower() in existing_variant_skus:
                            continue
                        stock_qty = 4 + _deterministic_int(v_sku, 28)
                        variant = ProductVariant(
                            product_id=product.id,
                            sku=v_sku,
                            size=sz,
                            color=color_value,
                            price=selling_price,
                            discount_percentage=Decimal(f"{discount_pct_int}.00"),
                            stock_quantity=stock_qty,
                            is_active=True,
                        )
                        db.add(variant)
                        db.flush()
                        existing_variant_skus.add(v_sku.lower())
                        stats["variants_created"] += 1
                        if s_idx == 0:
                            first_variant = variant

                    # Map primary variant into hub inventory (demonstrating Migration 004 variant_id FK!)
                    if first_variant is not None:
                        db.add(
                            Inventory(
                                product_id=product.id,
                                hub_id=hub.id,
                                variant_id=first_variant.id,
                                size=first_variant.size or "ONE SIZE",
                                quantity_available=first_variant.stock_quantity,
                                quantity_reserved=0,
                                reorder_threshold=4,
                            )
                        )
                        stats["inventory_created"] += 1

                    # Queue dynamic collection memberships
                    if seq % 10 == 0:
                        pending_collection_links.append((coll_map["new-arrivals"].id, product.id, seq))
                    if is_trending:
                        pending_collection_links.append((coll_map["trending-now"].id, product.id, seq))
                    if float(selling_price) < 1500 and seq % 3 == 0:
                        pending_collection_links.append((coll_map["budget-finds"].id, product.id, seq))
                    if spec["parent"] == "ethnic-traditional":
                        pending_collection_links.append((coll_map["ethnic-festive-edit"].id, product.id, seq))
                    if spec["parent"] == "winter-wear":
                        pending_collection_links.append((coll_map["winter-layering"].id, product.id, seq))
                    if spec["parent"] == "sportswear-activewear":
                        pending_collection_links.append((coll_map["activewear-lab"].id, product.id, seq))
                    if style == "Streetwear":
                        pending_collection_links.append((coll_map["streetwear-archive"].id, product.id, seq))
                    if style == "Old Money":
                        pending_collection_links.append((coll_map["old-money-capsule"].id, product.id, seq))
                    if "Office" in occasions:
                        pending_collection_links.append((coll_map["office-tailoring"].id, product.id, seq))
                    if spec["slug"] in {"mens-shirts", "womens-dresses", "womens-tops", "sunglasses"} and seq % 2 == 0:
                        pending_collection_links.append((coll_map["summer-essentials"].id, product.id, seq))

                    batch_count += 1
                    if batch_count % 50 == 0:
                        db.commit()
                        print(f"  Committed batch... created {stats['products_created']} products so far")

            db.commit()

            # 8. Insert collection links idempotently
            existing_links = {
                (cid, pid)
                for cid, pid in db.execute(
                    select(CollectionProduct.collection_id, CollectionProduct.product_id)
                ).all()
            }
            for cid, pid, order in pending_collection_links:
                if (cid, pid) in existing_links:
                    continue
                db.add(CollectionProduct(collection_id=cid, product_id=pid, display_order=order))
                existing_links.add((cid, pid))
                stats["collection_links_created"] += 1
            db.commit()

            # 9. Homepage sections (only create missing keys)
            for key, title, subtitle, stype, cid, banner, cta_lbl, cta_tgt, order, limit in HOMEPAGE_SECTIONS_SPEC:
                exists_sec = db.scalar(select(HomepageSection.id).where(HomepageSection.key == key))
                if exists_sec is not None:
                    continue
                db.add(
                    HomepageSection(
                        key=key,
                        title=title,
                        subtitle=subtitle,
                        section_type=stype,
                        collection_id=cid,
                        banner_image_url=banner,
                        cta_label=cta_lbl,
                        cta_target=cta_tgt,
                        display_order=order,
                        item_limit=limit,
                        is_active=True,
                    )
                )
                stats["homepage_sections_created"] += 1
            db.commit()
            return stats
        except SQLAlchemyError:
            db.rollback()
            raise


def main() -> int:
    print("STYLE CULTURE — Large-Scale Catalog Seeder (1,020+ GENERATED DEMO RECORDS)")
    print("Existing SC-DEMO-* records, users, and orders will NOT be modified or deleted.")
    try:
        stats = seed_large_catalog()
    except Exception as exc:
        print(f"ERROR: Large catalog seeding failed ({exc.__class__.__name__}: {exc})", file=sys.stderr)
        return 1
    finally:
        dispose_engine()

    print("\nSeeding summary:")
    for key, val in stats.items():
        print(f"  {key}: {val}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
