import assert from 'node:assert/strict';
import { test } from 'node:test';
import { postOfferPackPrice } from './catalog.types.ts';
import { bumpPrice, postOfferBadge, postPurchasePrice, savedPercent } from './checkout.types.ts';
import { cleanTrxId, isManualMethod, TRX_ID_PATTERN } from './payments.types.ts';

test('order bump: 20% off, rounded to 10 taka', () => {
  assert.equal(bumpPrice(480), 380);
  assert.equal(bumpPrice(990), 790);
  assert.equal(bumpPrice(350), 280);
});

test('order bump: never free, never above the price', () => {
  assert.equal(bumpPrice(10), 10);
  assert.equal(bumpPrice(5), 5);
});

test('thank-you offer: 50% off, rounded to 10 taka, never free', () => {
  assert.equal(postPurchasePrice(350), 180);
  assert.equal(postPurchasePrice(990), 500);
  assert.equal(postPurchasePrice(1250), 630);
  assert.equal(postPurchasePrice(10), 10);
});

test('thank-you offer: the percent set by the shop', () => {
  assert.equal(postPurchasePrice(500, 30), 350);
  assert.equal(postPurchasePrice(500, 90), 50);
});

test('thank-you offer: packs at the bundle price less the percent, whole taka per piece', () => {
  // one piece: same as postPurchasePrice
  assert.deepEqual(postOfferPackPrice(400, null, 50), {
    perPiece: 200,
    total: 200,
    compareAt: 400,
  });
  // 3 for ৳999 at ৳400 each, 50% off: 499.5 / 3 = 166.5 → 167 a piece
  const pack = { quantity: 3, discountPercent: 0, price: 999 };
  assert.deepEqual(postOfferPackPrice(400, pack, 50), {
    perPiece: 167,
    total: 501,
    compareAt: 1200,
  });
  // older percent bundle: 2 × 350 less 10% = 630, less 50% = 315 → 158 a piece
  const old = { quantity: 2, discountPercent: 10, price: null };
  assert.deepEqual(postOfferPackPrice(350, old, 50), { perPiece: 158, total: 316, compareAt: 700 });
});

test('TrxID: cleaned to upper-case letters and digits, 8–12 long', () => {
  assert.equal(cleanTrxId(' 9bx7-k2m4 qa '), '9BX7K2M4QA');
  assert.ok(TRX_ID_PATTERN.test('9BX7K2M4QA'));
  assert.ok(!TRX_ID_PATTERN.test('12AB'));
  assert.ok(!TRX_ID_PATTERN.test('9bx7k2m4qa'));
});

test('Send Money methods', () => {
  assert.ok(isManualMethod('bkash_manual'));
  assert.ok(isManualMethod('nagad_manual'));
  assert.ok(!isManualMethod('bkash'));
  assert.ok(!isManualMethod(null));
});

test('thank-you offer badge: {percent} filled in, empty = the default', () => {
  assert.equal(postOfferBadge('আজই {percent}% ছাড়!', 40), 'আজই 40% ছাড়!');
  assert.equal(postOfferBadge('Special price', 40), 'Special price');
  assert.equal(postOfferBadge('  ', 50), 'আপনার জন্য 50% ছাড়ে');
  assert.equal(postOfferBadge(null, 30), 'আপনার জন্য 30% ছাড়ে');
});

test("thank-you offer with no extra discount (0): the product's own saving", () => {
  assert.equal(postPurchasePrice(355, 0), 355);
  // one piece: its price, against the "was" price if there is one
  assert.deepEqual(postOfferPackPrice(400, null, 0), { perPiece: 400, total: 400, compareAt: 400 });
  assert.deepEqual(postOfferPackPrice(400, null, 0, 600), {
    perPiece: 400,
    total: 400,
    compareAt: 600,
  });
  // a pack: the bundle price, against the pack's compare-at (3 × 400 = 1200, sold for 999)
  const pack = { quantity: 3, discountPercent: 0, price: 999, compareAtPrice: 1500 };
  assert.deepEqual(postOfferPackPrice(400, pack, 0), {
    perPiece: 333,
    total: 999,
    compareAt: 1500,
  });
  assert.equal(savedPercent(999, 1500), 33);
  assert.equal(savedPercent(400, 400), 0);
});
