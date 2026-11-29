-- Links the launch article to its product by slug (Bengali product names can differ in Unicode
-- normalization, so the name match in the "blog" migration may find nothing).
UPDATE "blog_posts"
SET "product_id" = (SELECT "id" FROM "products" WHERE "slug" = 'premium-refrigerator-safety-lock' LIMIT 1)
WHERE "slug" = '7-easy-ways-to-baby-proof-your-home' AND "product_id" IS NULL;
