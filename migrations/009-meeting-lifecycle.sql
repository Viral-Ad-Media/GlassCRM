ALTER TABLE crm_inquiries ADD COLUMN IF NOT EXISTS meeting_outcome TEXT
  CHECK (meeting_outcome IN ('attended', 'no-show'));
ALTER TABLE crm_intake_mail ADD COLUMN IF NOT EXISTS appointment_at TIMESTAMPTZ;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid='crm_intake_mail'::regclass AND conname='crm_intake_mail_kind_check'
      AND pg_get_constraintdef(oid) NOT LIKE '%meeting-reminder%'
  ) THEN
    ALTER TABLE crm_intake_mail DROP CONSTRAINT crm_intake_mail_kind_check;
    ALTER TABLE crm_intake_mail ADD CONSTRAINT crm_intake_mail_kind_check
      CHECK (kind IN ('transactional', 'booking-reminder', 'meeting-reminder'));
  END IF;
END $$;
