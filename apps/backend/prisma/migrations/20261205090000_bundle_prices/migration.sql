-- AlterTable
ALTER TABLE "product_bundles" ADD COLUMN     "compare_at_price" INTEGER,
ADD COLUMN     "cost" INTEGER,
ADD COLUMN     "per_piece_text" VARCHAR(40),
ADD COLUMN     "price" INTEGER;
