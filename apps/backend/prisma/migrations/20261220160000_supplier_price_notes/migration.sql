-- Supplier price book: the owner's own note per product ("Always ৳110, can get ৳105").
-- Additive only: existing suppliers get an empty object.
ALTER TABLE "suppliers" ADD COLUMN "price_notes" JSONB NOT NULL DEFAULT '{}';
