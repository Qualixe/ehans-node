-- The product page's default FAQ (client's storefront demo PDP_FAQ) goes into Content → FAQs,
-- Products topic, ahead of the questions already there. Skipped for any question already saved.
UPDATE "faqs" SET "position" = "position" + 6
WHERE "category" = 'product'
  AND NOT EXISTS (SELECT 1 FROM "faqs" WHERE "question" = 'কীভাবে অর্ডার করব?');

INSERT INTO "faqs" ("id", "category", "question", "answer", "position", "updated_at")
SELECT gen_random_uuid(), 'product', v.question, v.answer, v.position, now()
FROM (VALUES
  ('কীভাবে অর্ডার করব?', 'পছন্দের অপশন বা প্যাক বেছে “Order now” চাপুন। নাম, মোবাইল নম্বর আর পুরো ঠিকানা দিয়ে অর্ডার কনফার্ম করুন — কোনো অ্যাকাউন্ট লাগবে না।', 1),
  ('ডেলিভারি পেতে কত দিন লাগবে?', 'অর্ডার কনফার্ম হওয়ার পর ঢাকার ভিতরে সাধারণত ১–২ দিন, ঢাকার বাইরে ২–৪ দিন। ছুটি বা খারাপ আবহাওয়ায় একটু দেরি হতে পারে।', 2),
  ('ডেলিভারি চার্জ কত?', 'ঢাকার ভিতরে {delivery_inside}, ঢাকার বাইরে {delivery_outside}।', 3),
  ('টাকা কি আগে দিতে হবে?', 'না। পণ্য হাতে পেয়ে ক্যাশ অন ডেলিভারিতে টাকা দেবেন। চাইলে বিকাশ বা নগদেও দিতে পারেন।', 4),
  ('পণ্য দেখে নিয়ে টাকা দিতে পারব?', 'হ্যাঁ। ডেলিভারি ম্যানের সামনে পার্সেল খুলে দেখে নিন, তারপর টাকা দিন। কোনো সমস্যা থাকলে সাথে সাথে আমাদের জানান।', 5),
  ('পণ্য ফেরত বা বদলানো যাবে?', 'হ্যাঁ। পণ্য ব্যবহার না করা থাকলে আর আসল বক্সে থাকলে ডেলিভারির ৭ দিনের মধ্যে ফেরত বা বদলানো যাবে। ভুল বা ভাঙা পণ্য পেলে আমরা বদলে দেব বা টাকা ফেরত দেব।', 6)
) AS v(question, answer, position)
WHERE NOT EXISTS (SELECT 1 FROM "faqs" WHERE "question" = 'কীভাবে অর্ডার করব?');
