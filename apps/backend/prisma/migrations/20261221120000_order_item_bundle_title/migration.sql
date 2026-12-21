-- The Bundle & Save offer an order line was priced at, shown on the thank-you page, invoices and slips.
-- Nullable: older orders and lines without a bundle keep NULL.
ALTER TABLE "order_items" ADD COLUMN "bundle_title" TEXT;
