-- CreateTable
CREATE TABLE "pages" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(80) NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "body_html" TEXT NOT NULL,
    "meta_description" VARCHAR(320),
    "position" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "pages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "pages_slug_key" ON "pages"("slug");

-- CreateIndex
CREATE INDEX "pages_is_active_position_idx" ON "pages"("is_active", "position");

-- The policy sections the store launched with (from the ehans-mart template), now editable in Content → Pages
INSERT INTO "pages" ("id", "slug", "title", "body_html", "position", "updated_at") VALUES
  (gen_random_uuid(), 'shipping', 'Shipping & Delivery', '<p>We deliver all over Bangladesh through trusted courier partners. Every order is confirmed by phone before it is shipped.</p><table><thead><tr><th>Area</th><th>Delivery time</th><th>Charge</th></tr></thead><tbody><tr><td>Inside Dhaka</td><td>1–2 days</td><td>{delivery_inside}</td></tr><tr><td>Outside Dhaka</td><td>2–4 days</td><td>{delivery_outside}</td></tr></tbody></table><ul><li>Delivery time starts after your order is confirmed by phone.</li><li>Some bundle offers (for example “Buy 3”) include free delivery.</li><li>Delays can happen during public holidays, Eid, bad weather or courier issues — we will keep you informed.</li><li>Please check the parcel in front of the delivery person before paying.</li></ul>', 1, now()),
  (gen_random_uuid(), 'refund', 'Return & Refund', '<p>Not satisfied? Return it easily — no stress, no hassle. You can request a return within <strong>7 days</strong> of receiving your order.</p><h3>You can return a product if</h3><ul><li>You received a wrong, damaged or defective product.</li><li>The product is unused and in its original box with all accessories.</li></ul><h3>We cannot accept a return if</h3><ul><li>The product is damaged by misuse, water or physical damage.</li><li>The product has been used, washed or its packaging is missing.</li><li>The return request is made after 7 days of delivery.</li></ul><h3>Refund process</h3><p>After we receive and check the returned product, your refund is sent within 3–7 working days through bKash, Nagad or bank transfer. If the product was wrong or damaged, we also cover the return delivery charge.</p>', 2, now()),
  (gen_random_uuid(), 'exchange', 'Exchange Policy', '<p>Want a different size, colour or pack? You can request an exchange within <strong>7 days</strong> of delivery, as long as the product is unused and in its original packaging.</p><ol><li>Call or WhatsApp us with your order number and the item you want instead.</li><li>Send the product back to us, or hand it to our delivery partner.</li><li>We ship the new item after checking the returned one. If the new item costs more, you pay the difference; if it costs less, we refund the difference.</li></ol><p>Exchange delivery charges are paid by the customer, except when we sent a wrong or defective product.</p>', 3, now()),
  (gen_random_uuid(), 'privacy', 'Privacy Policy', '<p>Your privacy matters to us. We only collect what we need to deliver your order and improve your shopping experience.</p><h3>Information we collect</h3><ul><li>Your name, phone number and delivery address when you place an order.</li><li>Your email address and message, if you contact us.</li><li>Basic browsing data such as device type and pages visited, to improve the website.</li></ul><h3>How we use it</h3><ul><li>To confirm, pack and deliver your order and to contact you about it.</li><li>To answer your questions and give customer support.</li><li>To tell you about offers, only if you choose to receive them.</li></ul><h3>Your information is safe</h3><p>We never sell your personal information. We share only the details needed for delivery with our courier partners. Your cart and recent searches are saved only in your own browser.</p>', 4, now()),
  (gen_random_uuid(), 'terms', 'Terms of Service', '<p>By using this website or placing an order with {store_name}, you agree to these terms.</p><ul><li>Prices, offers and stock can change without notice. The price shown when you place the order is the price you pay.</li><li>Product images are for reference; colour may look slightly different on different screens.</li><li>We may cancel an order if the product is out of stock, the details are incorrect, or the order looks fraudulent. You will be informed by phone.</li><li>Please give a correct name, phone number and address. Orders that are refused at delivery without a valid reason may not be accepted again.</li><li>These terms are governed by the laws of Bangladesh.</li></ul>', 5, now());
