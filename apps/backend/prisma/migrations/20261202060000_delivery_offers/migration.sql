-- Marketing → Discounts → Delivery offers
CREATE TABLE "delivery_offers" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "target" VARCHAR(20) NOT NULL,
    "min_subtotal" INTEGER NOT NULL DEFAULT 0,
    "product_ids" UUID[] DEFAULT ARRAY[]::UUID[],
    "landing_page_ids" UUID[] DEFAULT ARRAY[]::UUID[],
    "kind" VARCHAR(10) NOT NULL,
    "inside_fee" INTEGER NOT NULL DEFAULT 0,
    "outside_fee" INTEGER NOT NULL DEFAULT 0,
    "zone" VARCHAR(10) NOT NULL DEFAULT 'both',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "ends_at" TIMESTAMPTZ(3),
    "used" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "delivery_offers_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "delivery_offers_is_active_idx" ON "delivery_offers"("is_active");

ALTER TABLE "orders" ADD COLUMN "delivery_offer_id" UUID;

ALTER TABLE "orders" ADD CONSTRAINT "orders_delivery_offer_id_fkey" FOREIGN KEY ("delivery_offer_id") REFERENCES "delivery_offers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
