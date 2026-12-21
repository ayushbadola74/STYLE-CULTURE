-- STYLE CULTURE — Phase 2 Migration: Supabase Auth & Extended User Profile Columns
-- Target: PostgreSQL (idempotent; safely upgrades an existing Phase 1 `users` table)
-- Preserves all existing rows and does not drop or recreate any tables or data.
--
-- Columns added (matching app/models/user.py SQLAlchemy DDL):
--   - supabase_user_id    VARCHAR(64)   UNIQUE (nullable for pre-existing Phase 1 users)
--   - phone               VARCHAR(30)   nullable
--   - date_of_birth       DATE          nullable
--   - preferred_colors    JSON          nullable
--   - preferred_occasions JSON          nullable
--
-- Indexes added:
--   - ix_users_supabase_user_id (UNIQUE index on users.supabase_user_id)
--
-- Note: In PostgreSQL, UNIQUE indexes allow multiple NULL values, so pre-existing
-- Phase 1 rows remain valid while non-null Supabase auth UUIDs are strictly unique.

BEGIN;

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS supabase_user_id VARCHAR(64),
    ADD COLUMN IF NOT EXISTS phone VARCHAR(30),
    ADD COLUMN IF NOT EXISTS date_of_birth DATE,
    ADD COLUMN IF NOT EXISTS preferred_colors JSON,
    ADD COLUMN IF NOT EXISTS preferred_occasions JSON;

CREATE UNIQUE INDEX IF NOT EXISTS ix_users_supabase_user_id
    ON users (supabase_user_id);

COMMIT;
