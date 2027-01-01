-- V4: Add soft-delete status and deactivated_at timestamp to users table.
-- Deleted users remain in the database marked as 'inactive' so order/audit history stays intact.

ALTER TABLE users ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'active';
ALTER TABLE users ADD COLUMN IF NOT EXISTS deactivated_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_users_status ON users (status);
