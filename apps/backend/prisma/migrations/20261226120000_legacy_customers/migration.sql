-- Customers of the old website (WooCommerce): mobile number + order count only, for the order
-- table's New / Returning badge. Filled from Customers → Import old customers.
-- CreateTable
CREATE TABLE "legacy_customers" (
    "id" UUID NOT NULL,
    "phone" VARCHAR(11) NOT NULL,
    "orders_count" INTEGER NOT NULL,
    "last_seen_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "legacy_customers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "legacy_customers_phone_key" ON "legacy_customers"("phone");

