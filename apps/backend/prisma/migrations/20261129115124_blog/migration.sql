-- CreateTable
CREATE TABLE "blog_posts" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "category" VARCHAR(20) NOT NULL,
    "excerpt" VARCHAR(400) NOT NULL,
    "body_html" TEXT NOT NULL,
    "cover_image" TEXT,
    "highlights" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "product_id" UUID,
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "published_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "blog_posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blog_comments" (
    "id" UUID NOT NULL,
    "post_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "body" VARCHAR(2000) NOT NULL,
    "approved" BOOLEAN NOT NULL DEFAULT false,
    "ip_address" VARCHAR(45),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "blog_comments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "blog_posts_slug_key" ON "blog_posts"("slug");

-- CreateIndex
CREATE INDEX "blog_posts_published_at_idx" ON "blog_posts"("published_at");

-- CreateIndex
CREATE INDEX "blog_posts_product_id_idx" ON "blog_posts"("product_id");

-- CreateIndex
CREATE INDEX "blog_comments_post_id_approved_idx" ON "blog_comments"("post_id", "approved");

-- CreateIndex
CREATE INDEX "blog_comments_approved_created_at_idx" ON "blog_comments"("approved", "created_at");

-- AddForeignKey
ALTER TABLE "blog_posts" ADD CONSTRAINT "blog_posts_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blog_comments" ADD CONSTRAINT "blog_comments_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "blog_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The article the blog launched with (from the ehans-mart template), now editable in Content → Blog posts.
-- Its product is the refrigerator child lock when that product exists.
INSERT INTO "blog_posts" ("id", "slug", "title", "category", "excerpt", "body_html", "cover_image", "highlights", "product_id", "is_featured", "published_at", "updated_at") VALUES (gen_random_uuid(), '7-easy-ways-to-baby-proof-your-home', '7 Easy Ways To Baby-Proof Your Home Today', 'baby', 'When your baby starts crawling, every drawer, fridge and door becomes an adventure. These 7 simple steps — from child locks to safety helmets — help you keep your little one safe without turning your home upside down.', '<p>When your baby starts crawling, every drawer, fridge and door becomes an adventure. That curiosity is wonderful — but it also means small accidents can happen in seconds. The good news? You don’t need to change your whole home. These 7 simple steps keep your little one safe and give you peace of mind.</p><h2>1. Lock the fridge and freezer</h2><p>Toddlers love opening the fridge. Glass bottles, raw eggs and medicine stored inside can be dangerous, and an open door wastes electricity. A <strong>refrigerator child lock</strong> sticks on in seconds without any drilling, and adults can still open it easily with one hand.</p><h2>2. Secure cabinets and drawers</h2><p>Kitchen cabinets often hold cleaning liquids, knives and plastic bags. Use multi-functional cabinet locks on every low drawer and door your child can reach. Do a quick “crawl test” — get down to your baby’s height and see what they can grab.</p><ul><li>Move cleaning products and medicines to a high shelf.</li><li>Lock drawers with sharp tools like knives and scissors.</li><li>Keep plastic bags and small items out of reach.</li></ul><h2>3. Stop doors from slamming</h2><p>Little fingers get caught in closing doors more often than you think. An automatic door closer or a soft door stopper slows the door down, and door foam on the bottom gap also keeps out dust and mosquitoes.</p><h2>4. Protect the head while learning to walk</h2><p>Babies fall a lot between 8 and 18 months — it’s part of learning. A light, soft <strong>baby safety helmet</strong> protects the head from table corners and hard floors without making your baby uncomfortable.</p><blockquote>“Most home accidents with small children happen in the kitchen and living room — exactly where we spend the most time together.”</blockquote><h2>5. Cover sharp corners and edges</h2><p>Coffee tables, TV stands and bed frames are at the perfect height for a toddler’s head. Soft corner guards are cheap, easy to fit and remove the risk of painful bumps.</p><h2>6. Keep travel time safe too</h2><p>Safety doesn’t stop at the front door. On a bike or rickshaw, a <strong>baby riding safety belt</strong> keeps your child firmly attached to you, and a sun hat protects from the heat on sunny days.</p><h2>7. Check your home every month</h2><p>Your baby grows fast — what was out of reach last month may not be today. Walk around your home once a month, check every lock and stick-on item, and replace anything that has become loose.</p><h3>Quick checklist</h3><ul><li>Fridge & freezer locked</li><li>Low cabinets and drawers locked</li><li>Doors can’t slam on fingers</li><li>Sharp corners covered</li><li>Medicines and cleaners stored high</li></ul><p>Baby-proofing is not about saying “no” all day — it’s about creating a space where your child can explore freely and safely. Start with the kitchen today, and add one step each week.</p>', '/assets/images/ehans-product-267-1.jpg', ARRAY['Lock the fridge, cabinets and drawers', 'Use door stoppers and corner guards', 'Protect the head while learning to walk'], (SELECT "id" FROM "products" WHERE "name" = 'প্রিমিয়াম রেফ্রিজারেটর চাইল্ড লক' LIMIT 1), true, '2026-10-15T09:00:00+06:00', now());
