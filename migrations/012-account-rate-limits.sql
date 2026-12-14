CREATE TABLE IF NOT EXISTS crm_auth_limits (
  bucket TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL CHECK (attempts > 0),
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS crm_auth_limits_expiry_idx ON crm_auth_limits(expires_at);
