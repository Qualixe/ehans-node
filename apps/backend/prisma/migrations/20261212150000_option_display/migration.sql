-- Product page: show an option as buttons (default), colour swatches or variant images.
ALTER TABLE "product_options" ADD COLUMN "display" VARCHAR(10) NOT NULL DEFAULT 'buttons';
