-- STYLE CULTURE — Migration 007: AI Virtual Try-On Job Audit Table
-- Target: PostgreSQL / Supabase (idempotent; 100% additive; preserves ALL existing records)
-- Privacy note: Never stores raw user photographs or public image URLs.

BEGIN;

CREATE TABLE IF NOT EXISTS virtual_tryon_jobs (
    id VARCHAR(64) PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
    product_sku_snapshot VARCHAR(80),
    product_name_snapshot VARCHAR(255),
    category_snapshot VARCHAR(120),
    garment_category VARCHAR(30) NOT NULL DEFAULT 'auto',
    provider VARCHAR(40) NOT NULL,
    model_used VARCHAR(120) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'processing',
    consent_external_ai BOOLEAN NOT NULL DEFAULT FALSE,
    error_code VARCHAR(60),
    error_message TEXT,
    processing_ms INTEGER,
    expires_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    completed_at TIMESTAMP WITH TIME ZONE,
    CONSTRAINT ck_tryon_status_valid CHECK (status IN ('processing', 'completed', 'failed')),
    CONSTRAINT ck_tryon_garment_cat_valid CHECK (garment_category IN ('auto', 'tops', 'bottoms', 'one-pieces'))
);

CREATE INDEX IF NOT EXISTS ix_tryon_jobs_user_id ON virtual_tryon_jobs (user_id);
CREATE INDEX IF NOT EXISTS ix_tryon_jobs_product_id ON virtual_tryon_jobs (product_id);
CREATE INDEX IF NOT EXISTS ix_tryon_jobs_status ON virtual_tryon_jobs (status);
CREATE INDEX IF NOT EXISTS ix_tryon_jobs_created_at ON virtual_tryon_jobs (created_at);
CREATE INDEX IF NOT EXISTS ix_tryon_jobs_expires_at ON virtual_tryon_jobs (expires_at);

COMMIT;
