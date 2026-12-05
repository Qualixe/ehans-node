import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bundleDiscount, bundleDisplay } from './catalog.types.ts';

const fixed = { quantity: 3, discountPercent: 0, price: 999, compareAtPrice: 1500 };

test('a fixed-price bundle sells its pieces at the bundle price', () => {
  assert.equal(bundleDiscount(400, 3, fixed), 201);
  // twice the bundle: twice the discount
  assert.equal(bundleDiscount(400, 6, fixed), 402);
  assert.deepEqual(bundleDisplay(400, fixed), { total: 999, compareAt: 1500, savePercent: 33 });
});

test('a bundle never costs more than the pieces at the normal price', () => {
  assert.equal(bundleDiscount(300, 3, fixed), 0);
  assert.deepEqual(bundleDisplay(300, { ...fixed, compareAtPrice: null }), {
    total: 900,
    compareAt: null,
    savePercent: 0,
  });
});

test('older bundles take their percent off', () => {
  const old = { quantity: 2, discountPercent: 10, price: null, compareAtPrice: null };
  assert.equal(bundleDiscount(350, 2, old), 70);
  assert.deepEqual(bundleDisplay(350, old), { total: 630, compareAt: 700, savePercent: 10 });
});
