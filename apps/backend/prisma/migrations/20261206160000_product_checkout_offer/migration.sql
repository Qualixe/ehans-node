-- AlterTable
ALTER TABLE "products" ADD COLUMN     "checkout_offer_id" UUID;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_checkout_offer_id_fkey" FOREIGN KEY ("checkout_offer_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Keep today's checkout offer: each product starts with its first cross-sell ("Buy it with"
-- before "Complete your …", in the admin's order), which is what the checkout offered so far.
UPDATE "products" p
SET "checkout_offer_id" = r."related_product_id"
FROM (
  SELECT DISTINCT ON ("product_id") "product_id", "related_product_id"
  FROM "product_relations"
  WHERE "related_product_id" <> "product_id"
  ORDER BY "product_id", CASE WHEN "type" = 'BUY_WITH' THEN 0 ELSE 1 END, "position", "created_at"
) r
WHERE p."id" = r."product_id" AND p."checkout_offer_id" IS NULL;
