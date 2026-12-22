-- Orders placed before order lines kept their bundle name (20261221120000_order_item_bundle_title)
-- get it now, by the rule checkout prices them with: the biggest Bundle & Save offer not above the
-- line's pieces, named only when the pieces are whole packs of it ("… × 2" for two packs).
-- Only empty names are filled; nothing else changes.
WITH picks AS (
  SELECT oi.id, oi.quantity, t.quantity AS pack, btrim(t.title) AS title
  FROM order_items oi
  JOIN orders o ON o.id = oi.order_id
  JOIN products p ON p.id = oi.product_id
  CROSS JOIN LATERAL (
    SELECT b.quantity, b.title
    FROM product_bundles b
    WHERE b.product_id = oi.product_id AND b.quantity <= oi.quantity
    ORDER BY b.quantity DESC
    LIMIT 1
  ) t
  WHERE oi.bundle_title IS NULL
    AND p.bundles_enabled
    AND o.created_at < TIMESTAMPTZ '2026-12-21 13:00:00+00'
)
UPDATE order_items oi
SET bundle_title = CASE
  WHEN picks.quantity / picks.pack > 1 THEN picks.title || ' × ' || (picks.quantity / picks.pack)
  ELSE picks.title
END
FROM picks
WHERE oi.id = picks.id
  AND picks.pack >= 1
  AND picks.quantity % picks.pack = 0
  AND picks.title <> '';
