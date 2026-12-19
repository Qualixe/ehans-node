-- Product form "Thank-you offer": the product offered on the thank-you page after ordering this
-- one, and its percent off (both empty = the store's automatic pick and percent)
ALTER TABLE "products" ADD COLUMN "post_offer_id" UUID;
ALTER TABLE "products" ADD COLUMN "post_offer_percent" INTEGER;

ALTER TABLE "products" ADD CONSTRAINT "products_post_offer_id_fkey" FOREIGN KEY ("post_offer_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;
