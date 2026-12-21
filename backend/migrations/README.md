# Database Migrations

STYLE CULTURE uses clean, idempotent, transactional SQL migrations for PostgreSQL (no Alembic overhead at this stage).

## Applied Migrations

| File | Phase | Description |
| --- | --- | --- |
| `001_phase2_user_profile_auth.sql` | Phase 2 | Adds `supabase_user_id`, `phone`, `date_of_birth`, `preferred_colors`, and `preferred_occasions` to `users`, plus unique index `ix_users_supabase_user_id`. Safe to run on an existing Phase 1 database without losing data. |

## How to Apply (PostgreSQL)

1. Ensure `DATABASE_URL` points to your target PostgreSQL database (for example from `.env`).
2. Run migrations in numeric order using `psql`:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/migrations/001_phase2_user_profile_auth.sql
```

On Windows PowerShell:

```powershell
psql $env:DATABASE_URL -v ON_ERROR_STOP=1 -f backend/migrations/001_phase2_user_profile_auth.sql
```

> **Note:** On a brand-new empty database, create the Phase 1 base tables first (`Base.metadata.create_all(bind=get_engine())` includes the latest Phase 2 `users` columns automatically). Running `001_phase2_user_profile_auth.sql` afterward is safe and idempotent.

## Rollback Reference (Manual Only — Destructive to New Columns)

```sql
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
