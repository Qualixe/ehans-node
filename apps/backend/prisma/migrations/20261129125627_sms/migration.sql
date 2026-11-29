-- CreateTable
CREATE TABLE "sms_messages" (
    "id" UUID NOT NULL,
    "phone" VARCHAR(20) NOT NULL,
    "body" VARCHAR(1000) NOT NULL,
    "kind" VARCHAR(20) NOT NULL,
    "ok" BOOLEAN NOT NULL,
    "error" VARCHAR(300),
    "code" INTEGER,
    "order_number" VARCHAR(40),
    "sent_by_id" UUID,
    "sent_by_name" VARCHAR(100),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sms_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "sms_messages_created_at_idx" ON "sms_messages"("created_at");

-- CreateIndex
CREATE INDEX "sms_messages_order_number_idx" ON "sms_messages"("order_number");
