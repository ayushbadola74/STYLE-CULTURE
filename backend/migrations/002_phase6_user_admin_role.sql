-- STYLE CULTURE — Phase 6 Migration: Trusted Server-Side Admin Role
-- Target: PostgreSQL (idempotent; safely upgrades an existing Phase 2 `users` table)
-- Preserves all existing user rows. Existing users default strictly to role = 'user'.
--
-- Changes:
--   - Adds users.role VARCHAR(20) NOT NULL DEFAULT 'user'
--   - Adds CHECK constraint ck_users_role_valid (role IN ('user', 'admin'))
--   - Adds index ix_users_role ON users (role)
--
-- To grant admin access to a specific verified account (run manually by DB owner):
--   UPDATE users SET role = 'admin' WHERE email = 'admin@yourdomain.com';

BEGIN;

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'user';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'ck_users_role_valid'
          AND conrelid = 'users'::regclass
    ) THEN
        ALTER TABLE users
            ADD CONSTRAINT ck_users_role_valid CHECK (role IN ('user', 'admin'));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS ix_users_role
    ON users (role);

COMMIT;
