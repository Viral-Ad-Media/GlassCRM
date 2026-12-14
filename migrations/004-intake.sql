CREATE TABLE IF NOT EXISTS crm_inquiries (
  id UUID PRIMARY KEY,
  lead_id UUID NOT NULL UNIQUE REFERENCES crm_leads(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  appointment_at TIMESTAMPTZ UNIQUE,
  deal_id UUID REFERENCES crm_deals(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS crm_inquiries_created_idx ON crm_inquiries(created_at);

CREATE TABLE IF NOT EXISTS crm_intake_mail (
  id UUID PRIMARY KEY,
  inquiry_id UUID NOT NULL REFERENCES crm_inquiries(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'queued' CHECK (state IN ('queued','sent','failed','delivered','bounced')),
  provider_id TEXT,
  attempts INT NOT NULL DEFAULT 0,
  next_attempt TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS crm_intake_mail_provider_idx ON crm_intake_mail(provider_id);
CREATE INDEX IF NOT EXISTS crm_intake_mail_queue_idx ON crm_intake_mail(next_attempt) WHERE state='queued';
