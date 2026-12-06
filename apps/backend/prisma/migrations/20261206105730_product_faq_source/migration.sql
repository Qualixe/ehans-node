-- AlterTable
ALTER TABLE "products" ADD COLUMN     "faq_source" VARCHAR(10) NOT NULL DEFAULT 'default';


-- Products that already have their own questions keep showing them
UPDATE "products" SET "faq_source" = 'custom'
WHERE "faqs" IS NOT NULL AND jsonb_typeof("faqs") = 'array' AND jsonb_array_length("faqs") > 0;
