-- CreateTable
CREATE TABLE "trashed_orders" (
    "id" UUID NOT NULL,
    "number" VARCHAR(40) NOT NULL,
    "customer_name" TEXT NOT NULL,
    "phone" VARCHAR(30) NOT NULL,
    "status" VARCHAR(20) NOT NULL,
    "total" INTEGER NOT NULL,
    "items" INTEGER NOT NULL,
    "ordered_at" TIMESTAMPTZ(3) NOT NULL,
    "data" JSONB NOT NULL,
    "trashed_by_id" UUID,
    "trashed_by_name" VARCHAR(100),
    "trashed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trashed_orders_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "trashed_orders_number_key" ON "trashed_orders"("number");

-- CreateIndex
CREATE INDEX "trashed_orders_trashed_at_idx" ON "trashed_orders"("trashed_at");
