-- Product form "Checkout offer": the order bump's percent off (null = the default 20 %)
ALTER TABLE "products" ADD COLUMN "checkout_offer_percent" INTEGER;
