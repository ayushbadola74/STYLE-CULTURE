# Database Migrations

STYLE CULTURE uses clean, idempotent, transactional SQL migrations for PostgreSQL (no Alembic overhead at this stage).

## Applied Migrations

| File | Phase | Description |
| --- | --- | --- |
| `001_phase2_user_profile_auth.sql` | Phase 2 | Adds `supabase_user_id`, `phone`, `date_of_birth`, `preferred_colors`, and `preferred_occasions` to `users`, plus unique index `ix_users_supabase_user_id`. Safe to run on an existing Phase 1 database without losing data. |
| `002_phase6_user_admin_role.sql` | Phase 6 | Adds `role VARCHAR(20) NOT NULL DEFAULT 'user'`, check constraint `ck_users_role_valid` (`role IN ('user', 'admin')`), and index `ix_users_role` to `users`. Existing users default safely to `'user'`. |
| `003_phase7_scalable_marketplace.sql` | Phase 7 | Adds `brands`, `collections`, `collection_products`, `product_variants`, and `homepage_sections`, plus additive columns (`brand_id`, `specifications`, `is_trending`, `is_best_seller`, `is_featured`, `popularity_score`, `is_demo`) and composite indexes on `products`. Flags pre-existing `SC-DEMO-*` rows with `is_demo = true`. |
| `004_variant_inventory_and_search_indexes.sql` | Phase 7 | Adds nullable `inventory.variant_id` FK (`product_variants.id`, `ON DELETE SET NULL`), index `ix_inventory_variant_id`, enables `pg_trgm` in `extensions`, and creates GIN trigram indexes on `lower(name)`, `lower(brand)`, and `lower(sku)` on `products`. Applied live. |
| `005_phase8_ecommerce_experience.sql` | Phase 8 | Adds `carts`, `cart_items`, `wishlist_items`, `addresses`, `payments`, `order_status_history`, and `notifications`; extends `orders` and `order_items` with historical snapshots, Razorpay tracking, expanded statuses, and inventory deduction/restoration flags. Applied live. |
| `006_phase9_payments_notifications_hardening.sql` | Phase 9 | Adds deduplication (`dedupe_key`), retry tracking (`retry_count`, `max_retries`, `failure_type`, `last_error`, `last_attempt_at`, `sent_at`) to `notifications`, and creates `webhook_events` audit/idempotency table. Applied live. |
| `007_virtual_tryon_jobs.sql` | Virtual Try-On | Creates `virtual_tryon_jobs` audit metadata table (never stores raw user photographs or public image URLs). |

## How to Apply (PostgreSQL)

1. Ensure `DATABASE_URL` points to your target PostgreSQL database (for example from `.env`).
2. Run migrations in numeric order using `psql`:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/migrations/001_phase2_user_profile_auth.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/migrations/002_phase6_user_admin_role.sql
```

On Windows PowerShell:

```powershell
psql $env:DATABASE_URL -v ON_ERROR_STOP=1 -f backend/migrations/001_phase2_user_profile_auth.sql
psql $env:DATABASE_URL -v ON_ERROR_STOP=1 -f backend/migrations/002_phase6_user_admin_role.sql
```

## Granting Admin Access

Admin role is enforced strictly server-side in PostgreSQL (never writable via frontend or public APIs). After an admin signs up via Supabase and hits `/api/users/me` once (so their row exists in `users`), promote them manually in PostgreSQL:

```sql
UPDATE users SET role = 'admin' WHERE email = 'admin@yourdomain.com';
```

> **Note:** On a brand-new empty database, create base tables first (`Base.metadata.create_all(bind=get_engine())` includes the latest columns automatically). Running migrations afterward is safe and idempotent.

## Rollback Reference (Manual Only — Destructive to New Columns)

```sql
-- Rollback 002
BEGIN;
DROP INDEX IF EXISTS ix_users_role;
ALTER TABLE users DROP CONSTRAINT IF EXISTS ck_users_role_valid;
ALTER TABLE users DROP COLUMN IF EXISTS role;
COMMIT;

-- Rollback 001
BEGIN;
DROP INDEX IF EXISTS ix_users_supabase_user_id;
ALTER TABLE users
    DROP COLUMN IF EXISTS preferred_occasions,
    DROP COLUMN IF EXISTS preferred_colors,
    DROP COLUMN IF EXISTS date_of_birth,
    DROP COLUMN IF EXISTS phone,
    DROP COLUMN IF EXISTS supabase_user_id;
COMMIT;
```
