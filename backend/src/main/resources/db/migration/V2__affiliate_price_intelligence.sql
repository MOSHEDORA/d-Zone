-- V2: Safe, non-destructive PostgreSQL migration for Affiliate Price Intelligence & Buyhatke-style Tracking.
-- Preserves all existing tables and rows. Never drops or truncates data.

-- 1. Curated & API-synced multi-store affiliate product catalog
CREATE TABLE IF NOT EXISTS affiliate_products (
    product_id VARCHAR(128) PRIMARY KEY,
    brand VARCHAR(120) NOT NULL DEFAULT '',
    title VARCHAR(260) NOT NULL,
    category VARCHAR(100) NOT NULL DEFAULT '',
    sub_category VARCHAR(100) NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    mrp DOUBLE PRECISION NOT NULL DEFAULT 0,
    amazon_price DOUBLE PRECISION NOT NULL DEFAULT 0,
    flipkart_price DOUBLE PRECISION NOT NULL DEFAULT 0,
    amazon_rating DOUBLE PRECISION NOT NULL DEFAULT 0,
    flipkart_rating DOUBLE PRECISION NOT NULL DEFAULT 0,
    image_url VARCHAR(600) NOT NULL DEFAULT '',
    color VARCHAR(80) NOT NULL DEFAULT '',
    fabric VARCHAR(120) NOT NULL DEFAULT '',
    amazon_search_query VARCHAR(260) NOT NULL DEFAULT '',
    flipkart_search_query VARCHAR(260) NOT NULL DEFAULT '',
    amazon_asin VARCHAR(32) NOT NULL DEFAULT '',
    flipkart_pid VARCHAR(64) NOT NULL DEFAULT '',
    amazon_direct_url VARCHAR(600) NOT NULL DEFAULT '',
    flipkart_direct_url VARCHAR(600) NOT NULL DEFAULT '',
    extra_stores_json TEXT NOT NULL DEFAULT '[]',
    highlights_json TEXT NOT NULL DEFAULT '[]',
    match_keywords_json TEXT NOT NULL DEFAULT '[]',
    is_reference_price BOOLEAN NOT NULL DEFAULT TRUE,
    source VARCHAR(48) NOT NULL DEFAULT 'seeded_reference',
    active BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_aff_prod_cat_active ON affiliate_products (category, active);

-- 2. Daily price-history snapshots per product & store
CREATE TABLE IF NOT EXISTS price_history_snapshots (
    snapshot_id VARCHAR(160) PRIMARY KEY,
    product_id VARCHAR(128) NOT NULL,
    store VARCHAR(32) NOT NULL,
    price DOUBLE PRECISION NOT NULL,
    captured_date DATE NOT NULL,
    event_label VARCHAR(80) NOT NULL DEFAULT '',
    source VARCHAR(48) NOT NULL DEFAULT 'seeded_reference',
    captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_price_snapshot_prod_store_date UNIQUE (product_id, store, captured_date)
);

CREATE INDEX IF NOT EXISTS idx_price_hist_prod_date ON price_history_snapshots (product_id, captured_date);
CREATE INDEX IF NOT EXISTS idx_price_hist_captured_at ON price_history_snapshots (captured_at);

-- 3. Saved price-drop alerts (guest & authenticated users)
CREATE TABLE IF NOT EXISTS price_drop_alerts (
    alert_id VARCHAR(128) PRIMARY KEY,
    user_uid VARCHAR(128) NOT NULL DEFAULT '',
    user_email VARCHAR(160) NOT NULL DEFAULT '',
    product_id VARCHAR(128) NOT NULL,
    title VARCHAR(260) NOT NULL DEFAULT '',
    image_url VARCHAR(600) NOT NULL DEFAULT '',
    current_price DOUBLE PRECISION NOT NULL DEFAULT 0,
    target_price DOUBLE PRECISION NOT NULL,
    amazon_url VARCHAR(700) NOT NULL DEFAULT '',
    flipkart_url VARCHAR(700) NOT NULL DEFAULT '',
    channel VARCHAR(24) NOT NULL DEFAULT 'browser',
    contact VARCHAR(180) NOT NULL DEFAULT '',
    status VARCHAR(24) NOT NULL DEFAULT 'active',
    triggered_price DOUBLE PRECISION,
    triggered_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_price_alert_prod_status ON price_drop_alerts (product_id, status);
CREATE INDEX IF NOT EXISTS idx_price_alert_user ON price_drop_alerts (user_uid, created_at);
