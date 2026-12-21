-- STYLE CULTURE — Phase 8 Migration 005: Complete E-Commerce Experience
-- Target: PostgreSQL / Supabase (idempotent; 100% additive; preserves ALL 1,105 products & existing data)
--
-- What this migration adds:
--   1. New tables: carts, cart_items, wishlist_items, addresses, payments,
--      order_status_history, notifications
--   2. Additive columns & updated check constraint on orders & order_items
--      (historical product/price/address snapshots, Razorpay tracking, inventory flags)
--   3. Safe unique indexes preventing duplicate cart/wishlist rows and duplicate webhook/payment processing.

BEGIN;

-- 1. Extend existing orders table additively
ALTER TABLE orders
    DROP CONSTRAINT IF EXISTS ck_orders_status_valid;

ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS payment_status VARCHAR(30) NOT NULL DEFAULT 'pending',
    ADD COLUMN IF NOT EXISTS payment_method VARCHAR(30) NOT NULL DEFAULT 'razorpay',
    ADD COLUMN IF NOT EXISTS razorpay_order_id VARCHAR(80),
    ADD COLUMN IF NOT EXISTS razorpay_payment_id VARCHAR(80),
    ADD COLUMN IF NOT EXISTS shipping_charge NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS shipping_address_snapshot JSON,
    ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(80),
    ADD COLUMN IF NOT EXISTS inventory_deducted BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS inventory_restored BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS cancel_reason TEXT,
    ADD COLUMN IF NOT EXISTS return_requested_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS return_reason TEXT;

ALTER TABLE orders
    ADD CONSTRAINT ck_orders_status_valid CHECK (
        status IN ('pending', 'confirmed', 'processing', 'packed', 'shipped', 'out_for_delivery', 'delivered', 'cancelled', 'returned')
    );

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_orders_payment_status_valid') THEN
        ALTER TABLE orders ADD CONSTRAINT ck_orders_payment_status_valid
            CHECK (payment_status IN ('pending', 'authorized', 'paid', 'failed', 'refunded'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_orders_shipping_non_negative') THEN
        ALTER TABLE orders ADD CONSTRAINT ck_orders_shipping_non_negative
            CHECK (shipping_charge >= 0);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS ix_orders_payment_status ON orders (payment_status);
CREATE UNIQUE INDEX IF NOT EXISTS ix_orders_razorpay_order_id ON orders (razorpay_order_id) WHERE razorpay_order_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ix_orders_idempotency_key ON orders (idempotency_key) WHERE idempotency_key IS NOT NULL;

-- 2. Extend existing order_items table with historical snapshot columns
ALTER TABLE order_items
    ADD COLUMN IF NOT EXISTS variant_id INTEGER REFERENCES product_variants(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS product_name_snapshot VARCHAR(200),
    ADD COLUMN IF NOT EXISTS product_sku_snapshot VARCHAR(80),
    ADD COLUMN IF NOT EXISTS product_brand_snapshot VARCHAR(120),
    ADD COLUMN IF NOT EXISTS product_image_snapshot VARCHAR(500),
    ADD COLUMN IF NOT EXISTS color VARCHAR(50),
    ADD COLUMN IF NOT EXISTS discount_percentage NUMERIC(5, 2) NOT NULL DEFAULT 0.00;

ALTER TABLE order_items ALTER COLUMN size TYPE VARCHAR(30);
CREATE INDEX IF NOT EXISTS ix_order_items_variant_id ON order_items (variant_id);

-- 3. Shopping Carts
CREATE TABLE IF NOT EXISTS carts (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_carts_user_id ON carts (user_id);

CREATE TABLE IF NOT EXISTS cart_items (
    id SERIAL PRIMARY KEY,
    cart_id INTEGER NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    variant_id INTEGER REFERENCES product_variants(id) ON DELETE SET NULL,
    size VARCHAR(30),
    color VARCHAR(50),
    quantity INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    CONSTRAINT ck_cart_items_quantity_positive CHECK (quantity > 0)
);
CREATE INDEX IF NOT EXISTS ix_cart_items_cart_id ON cart_items (cart_id);
CREATE INDEX IF NOT EXISTS ix_cart_items_product_id ON cart_items (product_id);
CREATE INDEX IF NOT EXISTS ix_cart_items_variant_id ON cart_items (variant_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_cart_item_product_variant
    ON cart_items (cart_id, product_id, COALESCE(variant_id, 0), COALESCE(lower(size), ''), COALESCE(lower(color), ''));

-- 4. Wishlist Items
CREATE TABLE IF NOT EXISTS wishlist_items (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    variant_id INTEGER REFERENCES product_variants(id) ON DELETE SET NULL,
    size VARCHAR(30),
    color VARCHAR(50),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_wishlist_items_user_id ON wishlist_items (user_id);
CREATE INDEX IF NOT EXISTS ix_wishlist_items_product_id ON wishlist_items (product_id);
CREATE INDEX IF NOT EXISTS ix_wishlist_items_variant_id ON wishlist_items (variant_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_wishlist_user_product_variant
    ON wishlist_items (user_id, product_id, COALESCE(variant_id, 0));

-- 5. Customer Delivery Addresses
CREATE TABLE IF NOT EXISTS addresses (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    full_name VARCHAR(150) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    address_line TEXT NOT NULL,
    landmark VARCHAR(200),
    city VARCHAR(100) NOT NULL,
    state VARCHAR(100) NOT NULL,
    pincode VARCHAR(10) NOT NULL,
    address_type VARCHAR(20) NOT NULL DEFAULT 'home',
    is_default BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    CONSTRAINT ck_addresses_type_valid CHECK (address_type IN ('home', 'work', 'other'))
);
CREATE INDEX IF NOT EXISTS ix_addresses_user_id ON addresses (user_id);
CREATE INDEX IF NOT EXISTS ix_addresses_pincode ON addresses (pincode);

-- 6. Payments (Razorpay & idempotent webhook tracking)
CREATE TABLE IF NOT EXISTS payments (
    id SERIAL PRIMARY KEY,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    provider VARCHAR(30) NOT NULL DEFAULT 'razorpay',
    razorpay_order_id VARCHAR(80),
    razorpay_payment_id VARCHAR(80),
    razorpay_signature VARCHAR(255),
    webhook_event_id VARCHAR(120),
    amount NUMERIC(10, 2) NOT NULL,
    currency VARCHAR(3) NOT NULL DEFAULT 'INR',
    status VARCHAR(30) NOT NULL DEFAULT 'created',
    failure_reason TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    CONSTRAINT ck_payments_amount_non_negative CHECK (amount >= 0),
    CONSTRAINT ck_payments_status_valid CHECK (status IN ('created', 'authorized', 'paid', 'failed', 'refunded'))
);
CREATE INDEX IF NOT EXISTS ix_payments_order_id ON payments (order_id);
CREATE INDEX IF NOT EXISTS ix_payments_razorpay_order_id ON payments (razorpay_order_id);
CREATE UNIQUE INDEX IF NOT EXISTS ix_payments_razorpay_payment_id ON payments (razorpay_payment_id) WHERE razorpay_payment_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ix_payments_webhook_event_id ON payments (webhook_event_id) WHERE webhook_event_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_payments_status ON payments (status);

-- 7. Order Status History (Audit Trail)
CREATE TABLE IF NOT EXISTS order_status_history (
    id SERIAL PRIMARY KEY,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    from_status VARCHAR(30),
    to_status VARCHAR(30) NOT NULL,
    changed_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    note TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_order_status_history_order_id ON order_status_history (order_id);

-- 8. Notifications (In-app + optional SMTP email status)
CREATE TABLE IF NOT EXISTS notifications (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
    event_type VARCHAR(50) NOT NULL,
    channel VARCHAR(20) NOT NULL DEFAULT 'in_app',
    recipient_email VARCHAR(255),
    subject VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    delivery_status VARCHAR(30) NOT NULL DEFAULT 'in_app_only',
    is_read BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    CONSTRAINT ck_notifications_delivery_status_valid CHECK (
        delivery_status IN ('sent', 'pending_email_config', 'failed', 'in_app_only')
    )
);
CREATE INDEX IF NOT EXISTS ix_notifications_user_id ON notifications (user_id);
CREATE INDEX IF NOT EXISTS ix_notifications_order_id ON notifications (order_id);
CREATE INDEX IF NOT EXISTS ix_notifications_event_type ON notifications (event_type);

COMMIT;
