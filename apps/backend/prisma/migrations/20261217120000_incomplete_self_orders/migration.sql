-- Only staff turning an incomplete checkout into an order counts as "recovered".
-- Drafts that were marked recovered because the shopper finished the order on their own are
-- removed (the order's recovered_from_id is cleared by its ON DELETE SET NULL key).
DELETE FROM "incomplete_checkouts" ic
USING "orders" o
WHERE o."recovered_from_id" = ic."id"
  AND o."created_by_id" IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM "order_events" e
    WHERE e."order_id" = o."id"
      AND e."text" LIKE 'Recovered from incomplete checkout by %'
  );
