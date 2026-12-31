-- V3: Open Volunteer & Care Hub (keep Food, Pharmacy, Home Services & Logistics as COMING_SOON)
-- and add encrypted runtime environment/API key settings managed from the Admin Panel.

UPDATE vertical_feature_config
SET status = 'ACTIVE',
    banner_message = '',
    updated_by_email = 'flyway-v3-open-care',
    updated_at = NOW()
WHERE feature_key = 'volunteer'
  AND status = 'COMING_SOON'
  AND updated_by_email IN ('flyway-v1-seed', 'system-launch-seed', '');

CREATE TABLE IF NOT EXISTS app_runtime_settings (
    env_key VARCHAR(80) PRIMARY KEY,
    encrypted_value TEXT NOT NULL DEFAULT '',
    is_secret BOOLEAN NOT NULL DEFAULT TRUE,
    category VARCHAR(40) NOT NULL DEFAULT 'custom',
    updated_by_email VARCHAR(160) NOT NULL DEFAULT '',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
