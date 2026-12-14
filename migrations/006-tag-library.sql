DO $$
BEGIN
  IF to_regclass('crm_tags') IS NULL THEN
    CREATE TABLE crm_tags (
      key TEXT PRIMARY KEY,
      name TEXT NOT NULL
    );

    INSERT INTO crm_tags(key,name)
    SELECT DISTINCT ON (lower(btrim(tag.name))) lower(btrim(tag.name)), btrim(tag.name)
    FROM crm_leads lead
    CROSS JOIN LATERAL jsonb_array_elements_text(
      CASE WHEN jsonb_typeof(lead.data->'tags') = 'array' THEN lead.data->'tags' ELSE '[]'::jsonb END
    ) AS tag(name)
    WHERE char_length(btrim(tag.name)) BETWEEN 1 AND 40
      AND tag.name !~ '[,\r\n]'
    ORDER BY lower(btrim(tag.name)), lead.created_at, lead.id, tag.name;
  END IF;
END $$;
