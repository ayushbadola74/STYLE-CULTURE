-- STYLE CULTURE — Phase 7 Follow-Up Migration 004: Variant-Level Inventory & Search Indexes
-- Target: PostgreSQL / Supabase (idempotent; 100% additive; preserves ALL existing records)
--
-- Pre-flight verified (read-only against live Supabase):
--   - pg_trgm 1.6 is available in pg_available_extensions.
--   - Current database role (postgres) has CREATE privilege on schema `extensions`.
--
-- What this migration does:
--   1. Adds nullable `inventory.variant_id` referencing `product_variants(id)` ON DELETE SET NULL.
--      All existing inventory rows are preserved intact with `variant_id = NULL`.
--   2. Adds B-tree index `ix_inventory_variant_id` on `inventory (variant_id)`.
--   3. Enables `pg_trgm` in the Supabase-recommended `extensions` schema.
--   4. Adds GIN trigram indexes on lower(name), lower(brand), and lower(sku)
--      to accelerate case-insensitive substring search (`LOWER(col) LIKE '%term%'`) at scale.
--
-- IMPORTANT: Do NOT run against live Supabase until reviewed and explicitly approved.

BEGIN;

-- 1. Optional FK linking hub/size inventory rows to a specific product variant SKU
ALTER TABLE inventory
    ADD COLUMN IF NOT EXISTS variant_id INTEGER REFERENCES product_variants(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS ix_inventory_variant_id ON inventory (variant_id);

-- 2. Enable pg_trgm extension in Supabase's `extensions` schema
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

-- 3. GIN trigram indexes matching catalog search (`func.lower(col).like('%term%')`)
CREATE INDEX IF NOT EXISTS ix_products_name_trgm
    ON products USING gin (lower(name) extensions.gin_trgm_ops);

CREATE INDEX IF NOT EXISTS ix_products_brand_trgm
    ON products USING gin (lower(brand) extensions.gin_trgm_ops);

CREATE INDEX IF NOT EXISTS ix_products_sku_trgm
    ON products USING gin (lower(sku) extensions.gin_trgm_ops);

COMMIT;

-- Manual Rollback Reference (do not execute unless reverting migration 004):
-- BEGIN;
-- DROP INDEX IF EXISTS ix_products_sku_trgm;
-- DROP INDEX IF EXISTS ix_products_brand_trgm;
-- DROP INDEX IF EXISTS ix_products_name_trgm;
-- DROP INDEX IF EXISTS ix_inventory_variant_id;
-- ALTER TABLE inventory DROP COLUMN IF EXISTS variant_id;
-- -- Leave pg_trgm installed if other objects depend on it.
-- COMMIT;
