-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "billing_address" VARCHAR(500),
ADD COLUMN     "billing_name" VARCHAR(100),
ADD COLUMN     "billing_phone" VARCHAR(20);
