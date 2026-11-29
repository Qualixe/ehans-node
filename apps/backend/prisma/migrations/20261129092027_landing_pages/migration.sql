-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "landing_page_id" UUID;

-- CreateTable
CREATE TABLE "landing_pages" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(80) NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "product_id" UUID,
    "headline" VARCHAR(200) NOT NULL,
    "subheadline" VARCHAR(400),
    "hero_image" TEXT,
    "body_html" TEXT,
    "highlights" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "faqs" JSONB NOT NULL DEFAULT '[]',
    "cta_text" VARCHAR(60) NOT NULL,
    "meta_description" VARCHAR(320),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "landing_pages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "landing_pages_slug_key" ON "landing_pages"("slug");

-- CreateIndex
CREATE INDEX "landing_pages_product_id_idx" ON "landing_pages"("product_id");

-- CreateIndex
CREATE INDEX "orders_landing_page_id_idx" ON "orders"("landing_page_id");

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_landing_page_id_fkey" FOREIGN KEY ("landing_page_id") REFERENCES "landing_pages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "landing_pages" ADD CONSTRAINT "landing_pages_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;
