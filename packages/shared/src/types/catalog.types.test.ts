import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bundleDiscount, bundleDisplay, bundleSurcharge, bundleTotal } from './catalog.types.ts';

const fixed = { quantity: 3, discountPercent: 0, price: 999, compareAtPrice: 1500 };

test('a fixed-price bundle sells its pieces at the bundle price', () => {
  assert.equal(bundleDiscount(400, 3, fixed), 201);
  // twice the bundle: twice the discount
  assert.equal(bundleDiscount(400, 6, fixed), 402);
  assert.deepEqual(bundleDisplay(400, fixed), { total: 999, compareAt: 1500, savePercent: 33 });
});

test('a bundle set above its pieces still sells at its own price', () => {
  // 3 × ৳300 = ৳900, the bundle is ৳999: no discount, ৳99 more on the line
  assert.equal(bundleDiscount(300, 3, fixed), 0);
  assert.equal(bundleSurcharge(300, 3, fixed), 99);
  assert.equal(bundleTotal(300, 3, fixed), 999);
  assert.equal(bundleTotal(300, 6, fixed), 1998);
  assert.deepEqual(bundleDisplay(300, { ...fixed, compareAtPrice: null }), {
    total: 999,
    compareAt: null,
    savePercent: 0,
  });
  // below its pieces: the discount, nothing added
  assert.equal(bundleSurcharge(400, 3, fixed), 0);
  assert.equal(bundleTotal(400, 3, fixed), 999);
});

test('older bundles take their percent off', () => {
  const old = { quantity: 2, discountPercent: 10, price: null, compareAtPrice: null };
  assert.equal(bundleDiscount(350, 2, old), 70);
  assert.equal(bundleSurcharge(350, 2, old), 0);
  assert.deepEqual(bundleDisplay(350, old), { total: 630, compareAt: 700, savePercent: 10 });
});
