-- AlterTable
ALTER TABLE "landing_pages" ADD COLUMN     "offer_price" INTEGER,
ADD COLUMN     "offer_text" VARCHAR(160),
ADD COLUMN     "regular_price" INTEGER,
ADD COLUMN     "show_countdown" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "show_reviews" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "show_whatsapp" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "status" VARCHAR(10) NOT NULL DEFAULT 'live',
ADD COLUMN     "upsell_product_id" UUID,
ADD COLUMN     "video_url" VARCHAR(300),
ADD COLUMN     "visits" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX "landing_pages_upsell_product_id_idx" ON "landing_pages"("upsell_product_id");

-- AddForeignKey
ALTER TABLE "landing_pages" ADD CONSTRAINT "landing_pages_upsell_product_id_fkey" FOREIGN KEY ("upsell_product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Pages that were switched off become drafts; only these three statuses exist.
UPDATE "landing_pages" SET "status" = 'draft' WHERE "is_active" = false;
ALTER TABLE "landing_pages" ADD CONSTRAINT "landing_pages_status_check" CHECK ("status" IN ('live', 'draft', 'paused'));
