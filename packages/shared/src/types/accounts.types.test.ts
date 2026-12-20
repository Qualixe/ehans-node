import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  categoryLabel,
  customCategoryKey,
  expenseCategoryChoices,
  isCustomCategory,
  isMonthLocked,
  isPlCategory,
  supplierPriceBook,
} from './accounts.types.ts';

test('past months are locked unless opened again', () => {
  assert.equal(isMonthLocked('2026-11', '2026-12'), true);
  assert.equal(isMonthLocked('2026-12', '2026-12'), false);
  assert.equal(isMonthLocked('2027-01', '2026-12'), false);
  assert.equal(isMonthLocked('2026-11', '2026-12', ['2026-11']), false);
  assert.equal(isMonthLocked('2025-12', '2026-01'), true);
});

test("the shop's own categories", () => {
  assert.equal(customCategoryKey('  Office cleaning '), 'c:Office cleaning');
  assert.equal(isCustomCategory('c:Office cleaning'), true);
  assert.equal(isCustomCategory('c:'), false);
  assert.equal(isCustomCategory('rent'), false);
  assert.equal(isCustomCategory(null), false);
  assert.equal(categoryLabel('expense', 'c:Office cleaning'), 'Office cleaning');
  assert.equal(categoryLabel('expense', 'rent'), 'Office rent');
  assert.equal(categoryLabel('income', 'loan'), 'Loan received');
  assert.equal(categoryLabel('transfer', null), 'Transfer');
});

test('what counts in profit & loss', () => {
  assert.equal(isPlCategory('expense', 'ads'), true);
  assert.equal(isPlCategory('expense', 'c:Office cleaning'), true);
  assert.equal(isPlCategory('expense', 'stock'), false);
  assert.equal(isPlCategory('expense', 'withdrawal'), false);
  assert.equal(isPlCategory('expense', 'loan_repay'), false);
  assert.equal(isPlCategory('income', 'loan'), false);
  assert.equal(isPlCategory('income', 'cod_payout'), false);
  assert.equal(isPlCategory('income', 'refund_received'), true);
  assert.equal(isPlCategory('income', 'c:Something'), false);
  assert.equal(isPlCategory('transfer', null), false);
  assert.equal(isPlCategory('expense', 'unknown'), false);
});

test('expense choices skip system and hidden categories and add the shop’s own', () => {
  const keys = expenseCategoryChoices({
    customExpenses: ['Office cleaning'],
    hiddenExpenses: ['wifi'],
  }).map((c) => c.key);
  assert.equal(keys[0], 'ads');
  assert.equal(keys.at(-1), 'c:Office cleaning');
  for (const k of ['salary', 'stock', 'withdrawal', 'loan_repay', 'utilities', 'wifi']) {
    assert.equal(keys.includes(k), false, k);
  }
  assert.equal(
    expenseCategoryChoices({ customExpenses: [], hiddenExpenses: [] }).some(
      (c) => c.key === 'wifi',
    ),
    true,
  );
});

test('price book: last price per piece, the latest earlier one, newest first', () => {
  // [name, pieces (0 = not given), line total]
  const row = (id: string, date: string, items: [string, number, number][]) => ({
    id,
    supplier: { id: 's', name: 'S' },
    date,
    items: items.map(([name, quantity, total]) => ({
      productId: null,
      name,
      quantity,
      unitCost: quantity ? Math.round(total / quantity) : 0,
      total,
    })),
    total: 0,
    paid: 0,
    account: null,
    note: null,
    stockAdded: false,
  });
  // newest first, as the API sends them
  const book = supplierPriceBook([
    row('4', '2026-12-12', [['Tape', 0, 500]]),
    row('3', '2026-12-10', [['Belt', 10, 1100]]),
    row('2', '2026-11-02', [
      ['Bag', 5, 1500],
      ['belt ', 0, 900],
    ]),
    row('1', '2026-10-01', [['Belt', 50, 6000]]),
  ]);
  assert.deepEqual(
    book.map((r) => [r.key, r.times, r.last.perPiece, r.last.total, r.before]),
    [
      ['tape', 1, null, 500, null],
      ['belt', 3, 110, 1100, 120],
      ['bag', 1, 300, 1500, null],
    ],
  );
});
