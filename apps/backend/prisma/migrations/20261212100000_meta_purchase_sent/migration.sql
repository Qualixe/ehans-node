-- Meta Conversions API: Purchase sent once per order (placed, or when confirmed / delivered)
ALTER TABLE "orders" ADD COLUMN "meta_purchase_sent_at" TIMESTAMPTZ(3);
