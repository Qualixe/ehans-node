import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bumpPrice } from './checkout.types.ts';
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
