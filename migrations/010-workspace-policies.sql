DO $$
DECLARE relation_name TEXT;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='glasscrm_workspace') THEN
    CREATE ROLE glasscrm_workspace NOLOGIN NOINHERIT NOBYPASSRLS;
  END IF;
  EXECUTE format('GRANT glasscrm_workspace TO %I', current_user);
  GRANT USAGE ON SCHEMA public TO glasscrm_workspace;

  FOREACH relation_name IN ARRAY ARRAY['crm_leads','crm_deals','crm_activities','crm_events','crm_settings','crm_inquiries','crm_tags']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', relation_name);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO glasscrm_workspace', relation_name);
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname=current_schema() AND tablename=relation_name AND policyname='workspace_boundary') THEN
      EXECUTE format(
        'CREATE POLICY workspace_boundary ON %I TO glasscrm_workspace USING (workspace_id = nullif(current_setting(''glasscrm.workspace_id'',true),'''')::uuid)',
        relation_name
      );
    END IF;
  END LOOP;
  ALTER TABLE crm_intake_mail ENABLE ROW LEVEL SECURITY;
  GRANT SELECT, INSERT, UPDATE, DELETE ON crm_intake_mail TO glasscrm_workspace;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname=current_schema() AND tablename='crm_intake_mail' AND policyname='workspace_boundary') THEN
    CREATE POLICY workspace_boundary ON crm_intake_mail TO glasscrm_workspace
      USING (EXISTS (SELECT 1 FROM crm_inquiries i WHERE i.id=inquiry_id));
  END IF;
END $$;
