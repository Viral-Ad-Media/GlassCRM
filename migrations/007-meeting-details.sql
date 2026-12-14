ALTER TABLE crm_inquiries ADD COLUMN IF NOT EXISTS contact_phone TEXT;
ALTER TABLE crm_inquiries ADD COLUMN IF NOT EXISTS contact_phone_country TEXT;
ALTER TABLE crm_inquiries ADD COLUMN IF NOT EXISTS meeting_details JSONB;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid='crm_intake_mail'::regclass AND attname='kind' AND NOT attisdropped
  ) THEN
    ALTER TABLE crm_intake_mail ADD COLUMN kind TEXT NOT NULL DEFAULT 'transactional'
      CHECK (kind IN ('transactional', 'booking-reminder'));
    ALTER TABLE crm_intake_mail ADD COLUMN scheduled_at TIMESTAMPTZ;
    ALTER TABLE crm_intake_mail DROP CONSTRAINT crm_intake_mail_state_check;
    ALTER TABLE crm_intake_mail ADD CONSTRAINT crm_intake_mail_state_check
      CHECK (state IN ('queued','sent','failed','delivered','bounced','cancelled'));
    CREATE UNIQUE INDEX crm_intake_one_booking_reminder ON crm_intake_mail(inquiry_id)
      WHERE kind='booking-reminder';
  END IF;
END $$;
