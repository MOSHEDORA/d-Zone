-- V1: Safe, non-destructive PostgreSQL migration for D-Zone Kakinada Launch.
-- Preserves all existing tables and rows. Never drops or truncates data.

-- 1. Centralized vertical feature availability table
CREATE TABLE IF NOT EXISTS vertical_feature_config (
    feature_key VARCHAR(40) PRIMARY KEY,
    display_name VARCHAR(80) NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'COMING_SOON',
    launch_city VARCHAR(80) NOT NULL DEFAULT 'Kakinada',
    banner_message VARCHAR(320) NOT NULL DEFAULT '',
    description VARCHAR(240) NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    updated_by_email VARCHAR(160) NOT NULL DEFAULT '',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO vertical_feature_config (feature_key, display_name, status, launch_city, banner_message, description, sort_order, updated_by_email, updated_at)
VALUES
    ('marketplace', 'Marketplace', 'ACTIVE', 'Kakinada', '', 'General retail, electronics, clothing, home essentials, and accessories from verified local sellers.', 1, 'flyway-v1-seed', NOW()),
    ('kirana', 'Kirana / Groceries', 'ACTIVE', 'Kakinada', '', 'Local grocery shops, daily essentials, snacks, and household supplies delivered across Kakinada.', 2, 'flyway-v1-seed', NOW()),
    ('reuse', 'D-Zone ReUse', 'ACTIVE', 'Kakinada', '', 'Peer-to-peer second-hand buying and selling with free listings, chat, offers, and ad reporting.', 3, 'flyway-v1-seed', NOW()),
    ('food', 'Food & Dining', 'COMING_SOON', 'Kakinada', 'Food & Dining is launching soon in Kakinada! We are onboarding trusted local restaurants.', 'Fresh meals from local restaurants, tiffin centers, and bakeries.', 4, 'flyway-v1-seed', NOW()),
    ('pharmacy', 'Health & Pharmacy', 'COMING_SOON', 'Kakinada', 'Health & Pharmacy is launching soon in Kakinada! Licensed local pharmacies are being verified.', 'OTC wellness essentials and prescription-assisted local pharmacy delivery.', 5, 'flyway-v1-seed', NOW()),
    ('home_services', 'Home Services', 'COMING_SOON', 'Kakinada', 'Home Services is launching soon in Kakinada! Skilled local professionals are registering now.', 'Verified local electricians, plumbers, AC technicians, mechanics, and home helpers.', 6, 'flyway-v1-seed', NOW()),
    ('logistics', 'Logistics & Delivery', 'COMING_SOON', 'Kakinada', 'Standalone Logistics & Courier booking is launching soon in Kakinada. Local Marketplace & Kirana delivery remains active.', 'Standalone parcel booking and third-party courier hub partner module.', 7, 'flyway-v1-seed', NOW()),
    ('volunteer', 'Volunteer & Care Hub', 'COMING_SOON', 'Kakinada', 'Volunteer & Care Hub is launching soon in Kakinada! Stay tuned for community drives and donor alerts.', 'Community blood donor registry, food sharing alerts, and local volunteer drives.', 8, 'flyway-v1-seed', NOW())
ON CONFLICT (feature_key) DO NOTHING;

-- 2. Payment webhook idempotency & audit log
CREATE TABLE IF NOT EXISTS payment_webhook_events (
    event_id VARCHAR(128) PRIMARY KEY,
    gateway VARCHAR(32) NOT NULL DEFAULT 'razorpay',
    event_type VARCHAR(80) NOT NULL,
    gateway_order_id VARCHAR(128) NOT NULL DEFAULT '',
    payment_id VARCHAR(128) NOT NULL DEFAULT '',
    signature_valid BOOLEAN NOT NULL DEFAULT FALSE,
    payload_json TEXT NOT NULL DEFAULT '{}',
    processing_status VARCHAR(32) NOT NULL DEFAULT 'processed',
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Configurable commission rules (category or seller override)
CREATE TABLE IF NOT EXISTS commission_rules (
    rule_id VARCHAR(128) PRIMARY KEY,
    scope_type VARCHAR(24) NOT NULL,
    scope_value VARCHAR(128) NOT NULL,
    commission_rate DOUBLE PRECISION NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    notes VARCHAR(240) NOT NULL DEFAULT '',
    updated_by_email VARCHAR(160) NOT NULL DEFAULT '',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_comm_scope ON commission_rules (scope_type, scope_value);

-- 4. Immutable financial audit trail
CREATE TABLE IF NOT EXISTS financial_audit_log (
    audit_id VARCHAR(128) PRIMARY KEY,
    event_type VARCHAR(48) NOT NULL,
    actor_uid VARCHAR(128) NOT NULL DEFAULT '',
    actor_email VARCHAR(160) NOT NULL DEFAULT '',
    reference_id VARCHAR(128) NOT NULL DEFAULT '',
    amount_inr DOUBLE PRECISION NOT NULL DEFAULT 0,
    currency VARCHAR(8) NOT NULL DEFAULT 'INR',
    status VARCHAR(32) NOT NULL DEFAULT '',
    summary VARCHAR(500) NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fin_audit_ref ON financial_audit_log (reference_id);
CREATE INDEX IF NOT EXISTS idx_fin_audit_created ON financial_audit_log (created_at);

-- 5. Additive non-destructive columns on existing payment_ledger & orders tables (guarded if tables already exist)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'payment_ledger') THEN
        ALTER TABLE payment_ledger ADD COLUMN IF NOT EXISTS refund_id VARCHAR(128) NOT NULL DEFAULT '';
        ALTER TABLE payment_ledger ADD COLUMN IF NOT EXISTS refund_status VARCHAR(32) NOT NULL DEFAULT 'none';
        ALTER TABLE payment_ledger ADD COLUMN IF NOT EXISTS refund_amount_inr DOUBLE PRECISION NOT NULL DEFAULT 0;
        ALTER TABLE payment_ledger ADD COLUMN IF NOT EXISTS refund_reason VARCHAR(240) NOT NULL DEFAULT '';
        ALTER TABLE payment_ledger ADD COLUMN IF NOT EXISTS refunded_at TIMESTAMPTZ;
        ALTER TABLE payment_ledger ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(128) NOT NULL DEFAULT '';
        ALTER TABLE payment_ledger ADD COLUMN IF NOT EXISTS gateway_signature_verified BOOLEAN NOT NULL DEFAULT FALSE;
        CREATE INDEX IF NOT EXISTS idx_pl_payment_id ON payment_ledger (payment_id);
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'orders') THEN
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS commission_rate DOUBLE PRECISION;
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(128);
        CREATE INDEX IF NOT EXISTS idx_orders_number ON orders (order_number);
        CREATE INDEX IF NOT EXISTS idx_orders_buyer_created ON orders (buyer_id, created_at);
        CREATE INDEX IF NOT EXISTS idx_orders_seller_status ON orders (seller_id, status);
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'classified_listings') THEN
        CREATE INDEX IF NOT EXISTS idx_classified_status_city ON classified_listings (status, city);
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'volunteer_requests') THEN
        CREATE INDEX IF NOT EXISTS idx_vreq_status_type ON volunteer_requests (status, request_type);
    END IF;
END $$;
