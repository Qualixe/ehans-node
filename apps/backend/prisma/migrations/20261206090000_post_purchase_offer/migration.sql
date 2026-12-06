-- AlterTable
ALTER TABLE "order_items" ADD COLUMN     "post_purchase" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "post_offer" VARCHAR(10);

