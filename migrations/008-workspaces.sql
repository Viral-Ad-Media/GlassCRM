CREATE TABLE IF NOT EXISTS crm_workspaces (
  id UUID PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO crm_workspaces(id) VALUES ('00000000-0000-4000-8000-000000000001') ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS crm_memberships (
  workspace_id UUID NOT NULL REFERENCES crm_workspaces(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK(role IN ('owner','admin','member','viewer')),
  PRIMARY KEY (workspace_id,user_id)
);
CREATE INDEX IF NOT EXISTS crm_memberships_user_idx ON crm_memberships(user_id);

DO $$
DECLARE
  table_name TEXT;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid='crm_settings'::regclass AND attname='workspace_id' AND NOT attisdropped
  ) THEN
    FOREACH table_name IN ARRAY ARRAY['crm_leads','crm_deals','crm_activities','crm_events','crm_settings','crm_inquiries']
    LOOP
      EXECUTE format(
        'ALTER TABLE %I ADD COLUMN workspace_id UUID NOT NULL DEFAULT %L REFERENCES crm_workspaces(id)',
        table_name, '00000000-0000-4000-8000-000000000001'
      );
    END LOOP;

    ALTER TABLE crm_settings DROP CONSTRAINT crm_settings_pkey, ADD PRIMARY KEY(workspace_id);
    ALTER TABLE crm_inquiries DROP CONSTRAINT crm_inquiries_email_key, DROP CONSTRAINT crm_inquiries_appointment_at_key,
      ADD UNIQUE(workspace_id,email), ADD UNIQUE(workspace_id,appointment_at);
    ALTER TABLE crm_leads ADD UNIQUE(workspace_id,id);
    ALTER TABLE crm_deals ADD UNIQUE(workspace_id,id),
      ADD FOREIGN KEY(workspace_id,lead_id) REFERENCES crm_leads(workspace_id,id) DEFERRABLE INITIALLY DEFERRED;
    ALTER TABLE crm_activities
      ADD FOREIGN KEY(workspace_id,lead_id) REFERENCES crm_leads(workspace_id,id) DEFERRABLE INITIALLY DEFERRED,
      ADD FOREIGN KEY(workspace_id,deal_id) REFERENCES crm_deals(workspace_id,id) DEFERRABLE INITIALLY DEFERRED;
    ALTER TABLE crm_inquiries
      ADD FOREIGN KEY(workspace_id,lead_id) REFERENCES crm_leads(workspace_id,id) DEFERRABLE INITIALLY DEFERRED,
      ADD FOREIGN KEY(workspace_id,deal_id) REFERENCES crm_deals(workspace_id,id) DEFERRABLE INITIALLY DEFERRED;
    ALTER TABLE crm_events ADD COLUMN actor_id TEXT;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid='crm_tags'::regclass AND attname='workspace_id' AND NOT attisdropped
  ) THEN
    ALTER TABLE crm_tags
      ADD COLUMN workspace_id UUID NOT NULL DEFAULT '00000000-0000-4000-8000-000000000001' REFERENCES crm_workspaces(id),
      DROP CONSTRAINT crm_tags_pkey, ADD PRIMARY KEY(workspace_id,key);
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS crm_leads_workspace_email_idx ON crm_leads(workspace_id,lower(data->>'email'));
CREATE INDEX IF NOT EXISTS crm_activities_workspace_created_idx ON crm_activities(workspace_id,created_at DESC);
CREATE INDEX IF NOT EXISTS crm_events_workspace_timestamp_idx ON crm_events(workspace_id,timestamp DESC);
