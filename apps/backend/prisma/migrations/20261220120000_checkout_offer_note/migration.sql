-- Product form "Checkout offer": the line under the order bump for this product's offer
-- (null = the store's text in Settings → Store settings)
ALTER TABLE "products" ADD COLUMN "checkout_offer_note" VARCHAR(120);
