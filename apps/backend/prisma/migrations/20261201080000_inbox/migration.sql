-- CreateTable
CREATE TABLE "inbox_conversations" (
    "id" UUID NOT NULL,
    "channel" VARCHAR(20) NOT NULL,
    "external_id" VARCHAR(80) NOT NULL,
    "name" VARCHAR(120),
    "phone" VARCHAR(20),
    "last_message_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_text" VARCHAR(300),
    "last_inbound_at" TIMESTAMPTZ(3),
    "unread" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inbox_conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inbox_messages" (
    "id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "direction" VARCHAR(3) NOT NULL,
    "external_id" VARCHAR(200),
    "text" VARCHAR(4000),
    "attachments" JSONB,
    "status" VARCHAR(12) NOT NULL DEFAULT 'received',
    "error" VARCHAR(300),
    "sent_by_id" UUID,
    "sent_by_name" VARCHAR(100),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inbox_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "inbox_conversations_last_message_at_idx" ON "inbox_conversations"("last_message_at");

-- CreateIndex
CREATE UNIQUE INDEX "inbox_conversations_channel_external_id_key" ON "inbox_conversations"("channel", "external_id");

-- CreateIndex
CREATE UNIQUE INDEX "inbox_messages_external_id_key" ON "inbox_messages"("external_id");

-- CreateIndex
CREATE INDEX "inbox_messages_conversation_id_created_at_idx" ON "inbox_messages"("conversation_id", "created_at");

-- AddForeignKey
ALTER TABLE "inbox_messages" ADD CONSTRAINT "inbox_messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "inbox_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
