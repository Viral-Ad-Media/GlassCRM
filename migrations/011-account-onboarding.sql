CREATE TABLE IF NOT EXISTS crm_account_links (
  bucket TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  workspace_id UUID REFERENCES crm_workspaces(id) ON DELETE CASCADE,
  role TEXT CHECK(role IN ('admin','member','viewer')),
  invited_by TEXT REFERENCES "user"(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  CHECK ((workspace_id IS NULL AND role IS NULL AND invited_by IS NULL)
     OR (workspace_id IS NOT NULL AND role IS NOT NULL AND invited_by IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS crm_account_links_expiry_idx ON crm_account_links(expires_at);
CREATE TABLE IF NOT EXISTS crm_signup_acceptances (
  user_id TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  terms_url TEXT,
  privacy_url TEXT
);
