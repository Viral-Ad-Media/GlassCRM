CREATE TABLE IF NOT EXISTS crm_activities (
  id UUID PRIMARY KEY,
  lead_id UUID REFERENCES crm_leads(id) ON DELETE CASCADE,
  deal_id UUID REFERENCES crm_deals(id) ON DELETE CASCADE,
  data JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((lead_id IS NULL) <> (deal_id IS NULL))
);
CREATE INDEX IF NOT EXISTS crm_activities_lead_idx ON crm_activities(lead_id);
CREATE INDEX IF NOT EXISTS crm_activities_deal_idx ON crm_activities(deal_id);
CREATE INDEX IF NOT EXISTS crm_leads_email_idx ON crm_leads(lower(data->>'email'));
CREATE TABLE IF NOT EXISTS crm_pilot_members (
  user_id TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE
);
