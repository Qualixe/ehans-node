-- Products: draft status, low-stock level, max per order, pre-order, FAQ, video, SEO extras
ALTER TABLE "products"
  ADD COLUMN "is_draft" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "low_stock_alert" INTEGER,
  ADD COLUMN "max_per_order" INTEGER,
  ADD COLUMN "allow_preorder" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "faqs" JSONB,
  ADD COLUMN "video_url" VARCHAR(300),
  ADD COLUMN "focus_keyword" VARCHAR(100),
  ADD COLUMN "image_alt" VARCHAR(200);
