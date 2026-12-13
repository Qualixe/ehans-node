-- Contact form messages move to the admin Inbox ("Contact form" channel, one conversation per
-- phone number). Copy the existing ones in; contact_messages stays (read-only history) and is
-- marked read so the old Content badge doesn't count them twice. Data only, no schema change.

INSERT INTO "inbox_conversations"
  ("id", "channel", "external_id", "name", "phone", "last_message_at", "last_text",
   "last_inbound_at", "unread", "created_at")
SELECT
  gen_random_uuid(),
  'website',
  m."phone",
  (ARRAY_AGG(m."name" ORDER BY m."created_at" DESC))[1],
  m."phone",
  MAX(m."created_at"),
  LEFT((ARRAY_AGG(m."message" ORDER BY m."created_at" DESC))[1], 300),
  MAX(m."created_at"),
  COUNT(*) FILTER (WHERE m."read_at" IS NULL AND NOT m."archived"),
  MIN(m."created_at")
FROM "contact_messages" m
GROUP BY m."phone"
ON CONFLICT ("channel", "external_id") DO NOTHING;

INSERT INTO "inbox_messages"
  ("id", "conversation_id", "direction", "text", "status", "created_at")
SELECT
  gen_random_uuid(),
  c."id",
  'in',
  LEFT(
    'Subject: ' || m."subject"
      || CASE WHEN m."email" IS NOT NULL THEN E'\nEmail: ' || m."email" ELSE '' END
      || E'\n\n' || m."message",
    4000
  ),
  'received',
  m."created_at"
FROM "contact_messages" m
JOIN "inbox_conversations" c ON c."channel" = 'website' AND c."external_id" = m."phone";

UPDATE "contact_messages" SET "read_at" = NOW() WHERE "read_at" IS NULL;
