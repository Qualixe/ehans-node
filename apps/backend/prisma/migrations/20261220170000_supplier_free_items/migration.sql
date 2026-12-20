-- Accounts → Suppliers as the client's demo: a purchase line is any product name with optional
-- pieces and its total price; a supplier keeps the list of products they supply.

-- line total of a purchase line (older lines: pieces × cost per piece)
ALTER TABLE "supplier_purchase_items" ADD COLUMN "line_total" INTEGER NOT NULL DEFAULT 0;
UPDATE "supplier_purchase_items" SET "line_total" = "quantity" * "unit_cost";

-- products they supply (catalog product ids), started with the products already bought from them
ALTER TABLE "suppliers" ADD COLUMN "product_ids" UUID[] NOT NULL DEFAULT '{}';
UPDATE "suppliers" s SET "product_ids" = ARRAY(
  SELECT DISTINCT i."product_id"
  FROM "supplier_purchase_items" i
  JOIN "supplier_purchases" p ON p."id" = i."purchase_id"
  JOIN "products" pr ON pr."id" = i."product_id"
  WHERE p."supplier_id" = s."id"
);
