-- STYLE CULTURE — Phase 7 Migration: Scalable Fashion Marketplace Architecture
-- Target: PostgreSQL (idempotent; safely upgrades existing Phase 0–6 database)
-- Preserves ALL existing tables, categories, products, users, images, and inventory.
--
-- New tables:
--   - brands
--   - collections
--   - collection_products (many-to-many join between collections and products)
--   - product_variants (SKU-level size/color/price/discount/stock)
--   - homepage_sections (admin-controlled dynamic storefront ordering & banners)
--
-- Additive columns on products:
--   - brand_id          INTEGER REFERENCES brands(id) ON DELETE SET NULL
--   - specifications    JSON
--   - is_trending       BOOLEAN NOT NULL DEFAULT false
--   - is_best_seller    BOOLEAN NOT NULL DEFAULT false
--   - is_featured       BOOLEAN NOT NULL DEFAULT false
--   - popularity_score  INTEGER NOT NULL DEFAULT 0
--   - is_demo           BOOLEAN NOT NULL DEFAULT false
--
-- Performance indexes for thousands of products:
--   - ix_products_active_price
--   - ix_products_active_created
--   - ix_products_active_popularity
--   - ix_products_active_cat_price
--   - ix_products_color
--   - ix_products_brand_id
--   - ix_products_is_trending
--   - ix_products_is_best_seller
--   - ix_products_is_featured
--   - ix_products_popularity_score
--   - ix_products_is_demo

BEGIN;

-- 1. Brands
CREATE TABLE IF NOT EXISTS brands (
    id SERIAL PRIMARY KEY,
    name VARCHAR(120) NOT NULL UNIQUE,
    slug VARCHAR(140) NOT NULL UNIQUE,
    description TEXT,
    logo_url VARCHAR(500),
    website_url VARCHAR(500),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_brands_name ON brands (name);
CREATE INDEX IF NOT EXISTS ix_brands_slug ON brands (slug);
CREATE INDEX IF NOT EXISTS ix_brands_is_active ON brands (is_active);

-- 2. Collections
CREATE TABLE IF NOT EXISTS collections (
    id SERIAL PRIMARY KEY,
    name VARCHAR(120) NOT NULL UNIQUE,
    slug VARCHAR(140) NOT NULL UNIQUE,
    description TEXT,
    banner_url VARCHAR(500),
    display_order INTEGER NOT NULL DEFAULT 0,
    is_featured BOOLEAN NOT NULL DEFAULT false,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    CONSTRAINT ck_collections_display_order_non_negative CHECK (display_order >= 0)
);
CREATE INDEX IF NOT EXISTS ix_collections_slug ON collections (slug);
CREATE INDEX IF NOT EXISTS ix_collections_display_order ON collections (display_order);
CREATE INDEX IF NOT EXISTS ix_collections_is_featured ON collections (is_featured);
CREATE INDEX IF NOT EXISTS ix_collections_is_active ON collections (is_active);

-- 3. Product additive columns
ALTER TABLE products
    ADD COLUMN IF NOT EXISTS brand_id INTEGER REFERENCES brands(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS specifications JSON,
    ADD COLUMN IF NOT EXISTS is_trending BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS is_best_seller BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS is_featured BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS popularity_score INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT false;

-- Mark pre-existing seeded SC-DEMO-* records clearly as demo data
UPDATE products SET is_demo = true WHERE sku LIKE 'SC-DEMO-%' AND is_demo = false;

CREATE INDEX IF NOT EXISTS ix_products_brand_id ON products (brand_id);
CREATE INDEX IF NOT EXISTS ix_products_color ON products (color);
CREATE INDEX IF NOT EXISTS ix_products_is_trending ON products (is_trending);
CREATE INDEX IF NOT EXISTS ix_products_is_best_seller ON products (is_best_seller);
CREATE INDEX IF NOT EXISTS ix_products_is_featured ON products (is_featured);
CREATE INDEX IF NOT EXISTS ix_products_popularity_score ON products (popularity_score);
CREATE INDEX IF NOT EXISTS ix_products_is_demo ON products (is_demo);
CREATE INDEX IF NOT EXISTS ix_products_active_price ON products (is_active, price);
CREATE INDEX IF NOT EXISTS ix_products_active_created ON products (is_active, created_at);
CREATE INDEX IF NOT EXISTS ix_products_active_popularity ON products (is_active, popularity_score);
CREATE INDEX IF NOT EXISTS ix_products_active_cat_price ON products (is_active, category_id, price);

-- 4. Collection <-> Product many-to-many
CREATE TABLE IF NOT EXISTS collection_products (
    id SERIAL PRIMARY KEY,
    collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    display_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    CONSTRAINT uq_collection_product UNIQUE (collection_id, product_id),
    CONSTRAINT ck_collection_products_display_order_non_negative CHECK (display_order >= 0)
);
CREATE INDEX IF NOT EXISTS ix_collection_products_collection_id ON collection_products (collection_id);
CREATE INDEX IF NOT EXISTS ix_collection_products_product_id ON collection_products (product_id);
CREATE INDEX IF NOT EXISTS ix_collection_products_collection_order ON collection_products (collection_id, display_order);

-- 5. Product Variants (SKU-level size, color, price, discount, stock)
CREATE TABLE IF NOT EXISTS product_variants (
    id SERIAL PRIMARY KEY,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    sku VARCHAR(80) NOT NULL UNIQUE,
    size VARCHAR(30),
    color VARCHAR(50),
    price NUMERIC(10, 2) NOT NULL,
    discount_percentage NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
    stock_quantity INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    CONSTRAINT ck_product_variants_price_non_negative CHECK (price >= 0),
    CONSTRAINT ck_product_variants_discount_range CHECK (discount_percentage >= 0 AND discount_percentage <= 100),
    CONSTRAINT ck_product_variants_stock_non_negative CHECK (stock_quantity >= 0)
);
CREATE INDEX IF NOT EXISTS ix_product_variants_product_id ON product_variants (product_id);
CREATE INDEX IF NOT EXISTS ix_product_variants_sku ON product_variants (sku);
CREATE INDEX IF NOT EXISTS ix_product_variants_size ON product_variants (size);
CREATE INDEX IF NOT EXISTS ix_product_variants_color ON product_variants (color);
CREATE INDEX IF NOT EXISTS ix_product_variants_product_active ON product_variants (product_id, is_active);

-- 6. Admin-Controlled Homepage Sections & Banners
CREATE TABLE IF NOT EXISTS homepage_sections (
    id SERIAL PRIMARY KEY,
    key VARCHAR(80) NOT NULL UNIQUE,
    title VARCHAR(160) NOT NULL,
    subtitle VARCHAR(300),
    section_type VARCHAR(40) NOT NULL,
    collection_id INTEGER REFERENCES collections(id) ON DELETE SET NULL,
    banner_image_url VARCHAR(500),
    cta_label VARCHAR(80),
    cta_target VARCHAR(160),
    display_order INTEGER NOT NULL DEFAULT 0,
    item_limit INTEGER NOT NULL DEFAULT 8,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    CONSTRAINT ck_homepage_sections_type_valid CHECK (
        section_type IN ('banner', 'featured_collections', 'new_arrivals', 'trending', 'best_sellers', 'recommended', 'collection')
    ),
    CONSTRAINT ck_homepage_sections_display_order_non_negative CHECK (display_order >= 0),
    CONSTRAINT ck_homepage_sections_item_limit_range CHECK (item_limit >= 1 AND item_limit <= 24)
);
CREATE INDEX IF NOT EXISTS ix_homepage_sections_key ON homepage_sections (key);
CREATE INDEX IF NOT EXISTS ix_homepage_sections_section_type ON homepage_sections (section_type);
CREATE INDEX IF NOT EXISTS ix_homepage_sections_collection_id ON homepage_sections (collection_id);
CREATE INDEX IF NOT EXISTS ix_homepage_sections_display_order ON homepage_sections (display_order);
CREATE INDEX IF NOT EXISTS ix_homepage_sections_is_active ON homepage_sections (is_active);

COMMIT;
