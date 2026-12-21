-- STYLE CULTURE — Phase 9 Migration 006: Notification Retries, Deduplication & Webhook Events
-- Target: PostgreSQL / Supabase (idempotent; 100% additive; preserves ALL existing records)

BEGIN;

-- 1. Extend notifications table with deduplication & retry tracking
ALTER TABLE notifications
    DROP CONSTRAINT IF EXISTS ck_notifications_delivery_status_valid;

ALTER TABLE notifications
    ADD COLUMN IF NOT EXISTS dedupe_key VARCHAR(160),
    ADD COLUMN IF NOT EXISTS retry_count INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS max_retries INTEGER NOT NULL DEFAULT 3,
    ADD COLUMN IF NOT EXISTS failure_type VARCHAR(20),
    ADD COLUMN IF NOT EXISTS last_error TEXT,
    ADD COLUMN IF NOT EXISTS last_attempt_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS sent_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE notifications
    ADD CONSTRAINT ck_notifications_delivery_status_valid CHECK (
        delivery_status IN ('sent', 'pending_email_config', 'pending_retry', 'failed', 'in_app_only')
    );

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_notifications_failure_type_valid') THEN
        ALTER TABLE notifications ADD CONSTRAINT ck_notifications_failure_type_valid
            CHECK (failure_type IS NULL OR failure_type IN ('temporary', 'permanent'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ck_notifications_retry_non_negative') THEN
        ALTER TABLE notifications ADD CONSTRAINT ck_notifications_retry_non_negative
            CHECK (retry_count >= 0 AND max_retries >= 0);
    END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS ix_notifications_dedupe_key
    ON notifications (dedupe_key) WHERE dedupe_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_notifications_delivery_status
    ON notifications (delivery_status);

-- 2. Dedicated webhook_events audit & idempotency table
CREATE TABLE IF NOT EXISTS webhook_events (
    id SERIAL PRIMARY KEY,
    provider VARCHAR(30) NOT NULL DEFAULT 'razorpay',
    event_id VARCHAR(120) UNIQUE,
    event_name VARCHAR(80) NOT NULL,
    razorpay_order_id VARCHAR(80),
    razorpay_payment_id VARCHAR(80),
    processing_status VARCHAR(40) NOT NULL DEFAULT 'received',
    note TEXT,
    received_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    processed_at TIMESTAMP WITH TIME ZONE
);
CREATE INDEX IF NOT EXISTS ix_webhook_events_event_name ON webhook_events (event_name);
CREATE INDEX IF NOT EXISTS ix_webhook_events_order_id ON webhook_events (razorpay_order_id);
CREATE INDEX IF NOT EXISTS ix_webhook_events_status ON webhook_events (processing_status);
CREATE INDEX IF NOT EXISTS ix_webhook_events_received_at ON webhook_events (received_at);

COMMIT;
