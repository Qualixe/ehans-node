-- CreateTable
CREATE TABLE "faqs" (
    "id" UUID NOT NULL,
    "category" VARCHAR(20) NOT NULL,
    "question" VARCHAR(300) NOT NULL,
    "answer" VARCHAR(3000) NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "faqs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "faqs_is_active_category_position_idx" ON "faqs"("is_active", "category", "position");

-- The questions the FAQ page launched with (from the ehans-mart template), now editable in Content → FAQs
INSERT INTO "faqs" ("id", "category", "question", "answer", "position", "updated_at") VALUES
  (gen_random_uuid(), 'order', 'How do I place an order?', 'Open the product, choose the option or pack you want and click Buy Now. Give your name, phone number and full address, then confirm the order. You can also call or WhatsApp us at {phone} to order.', 1, now()),
  (gen_random_uuid(), 'order', 'Do I need an account to order?', 'No. You can order as a guest — only your name, phone number and address are needed.', 2, now()),
  (gen_random_uuid(), 'order', 'How do I know my order is confirmed?', 'After you place an order, our team calls you to confirm the product, quantity and address before we dispatch the parcel. Please keep your phone on.', 3, now()),
  (gen_random_uuid(), 'order', 'Can I change or cancel my order?', 'Yes, before the parcel is shipped. Just tell us on the confirmation call, or call / WhatsApp us as soon as possible.', 4, now()),
  (gen_random_uuid(), 'delivery', 'How long does delivery take?', 'Inside Dhaka usually 1–2 days and outside Dhaka 2–4 days after your order is confirmed. Holidays or bad weather can cause small delays.', 1, now()),
  (gen_random_uuid(), 'delivery', 'How much is the delivery charge?', '{delivery_inside} inside Dhaka and {delivery_outside} outside Dhaka. Some bundle offers (like “Buy 3”) include free delivery.', 2, now()),
  (gen_random_uuid(), 'delivery', 'Do you deliver all over Bangladesh?', 'Yes. We deliver to all 64 districts through trusted courier partners.', 3, now()),
  (gen_random_uuid(), 'delivery', 'Can I check the product before paying?', 'Yes. Please open and check the parcel in front of the delivery person, then pay. If anything is wrong, tell us right away.', 4, now()),
  (gen_random_uuid(), 'payment', 'Which payment methods do you accept?', 'We offer Cash on Delivery all over Bangladesh. You can also pay by bKash or Nagad if you prefer — ask our team on the confirmation call.', 1, now()),
  (gen_random_uuid(), 'payment', 'Do I have to pay in advance?', 'No advance payment is needed. You pay only when the product reaches your hands.', 2, now()),
  (gen_random_uuid(), 'payment', 'Are there any hidden charges?', 'No. You pay the product price plus the delivery charge shown at checkout — nothing else.', 3, now()),
  (gen_random_uuid(), 'return', 'Can I return a product?', 'Yes. If the product is unused and in its original box, you can request a return within 7 days of delivery. Products damaged by misuse or water cannot be returned. Read the return policy →', 1, now()),
  (gen_random_uuid(), 'return', 'I received a wrong or damaged product. What now?', 'Sorry about that! Call or WhatsApp us with your order number and a photo of the product. We will replace it or refund you, and we cover the return delivery charge.', 2, now()),
  (gen_random_uuid(), 'return', 'Can I exchange for another size or colour?', 'Yes, within 7 days of delivery if the product is unused.', 3, now()),
  (gen_random_uuid(), 'return', 'How long does a refund take?', 'After we receive and check the returned product, the refund is sent within 3–7 working days by bKash, Nagad or bank transfer.', 4, now()),
  (gen_random_uuid(), 'product', 'Are your products quality checked?', 'Yes. Every product is checked by our team before it is packed and shipped from our hub in Rangpur.', 1, now()),
  (gen_random_uuid(), 'product', 'Will the product look the same as the picture?', 'We use real product photos. The colour can look slightly different because of screen light and settings.', 2, now()),
  (gen_random_uuid(), 'product', 'A product is out of stock. When will it be back?', 'Most products are restocked quickly. Message us on WhatsApp and we will let you know as soon as it is available.', 3, now());
