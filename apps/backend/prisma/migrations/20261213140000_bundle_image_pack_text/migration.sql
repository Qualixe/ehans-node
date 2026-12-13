-- Bundle offers: an optional picture for the package (landing pages' package cards).
ALTER TABLE "product_bundles" ADD COLUMN "image" VARCHAR(200);

-- Landing pages: show each bundle's own text under its package (on by default). The per-page
-- texts in "pack_notes" are no longer used; the column stays until a later clean-up.
ALTER TABLE "landing_pages" ADD COLUMN "show_pack_text" BOOLEAN NOT NULL DEFAULT true;
