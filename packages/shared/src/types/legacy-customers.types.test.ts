import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  customerBadge,
  legacyCustomersFromCsv,
  normalizeBdMobile,
  parseCsvText,
} from './legacy-customers.types.ts';

test('old site numbers: every way of writing a BD mobile becomes 01XXXXXXXXX', () => {
  for (const raw of [
    '01712345678',
    '+8801712345678',
    '008801712345678',
    '017-1234 5678',
    '1712345678',
    '০১৭১২৩৪৫৬৭৮',
    '01712345678\u202c',
  ])
    assert.equal(normalizeBdMobile(raw), '01712345678', raw);
  for (const raw of ['', '0171234567', '017123456789', '01212345678', 'n/a'])
    assert.equal(normalizeBdMobile(raw), null, raw);
});

test('csv: quotes, commas and line breaks inside quotes, CRLF and a BOM', () => {
  assert.deepEqual(parseCsvText('\ufeffa,"b, c","d ""e"""\r\n1,"x\ny",\n\n'), [
    ['a', 'b, c', 'd "e"'],
    ['1', 'x\ny', ''],
  ]);
});

test('woocommerce users export: one account = one order, staff left out, newest date kept', () => {
  const csv = [
    'ID,Name,Email,Phone,"Email Status",Roles,"Created Date"',
    '1,Owner,o@example.com,01700000001,Verified,super_admin,"2025-07-20 13:42"',
    '2,A,a@example.com,01711111111,Unverified,,"2026-03-07 20:23"',
    '3,A again,b@example.com,+8801711111111,Unverified,,"2026-05-01 09:00"',
    '4,B,c@example.com,01822222222,Unverified,customer,"2026-03-08 02:39"',
    '5,Bad,d@example.com,0171234,Unverified,,"2026-03-08 02:39"',
  ].join('\n');
  const r = legacyCustomersFromCsv(parseCsvText(csv));
  assert.equal(r.rows, 5);
  assert.equal(r.skipped, 1);
  assert.equal(r.invalid, 1);
  assert.deepEqual(r.entries, [
    { phone: '01711111111', orders: 2, lastSeen: '2026-05-01T03:00:00.000Z' },
    { phone: '01822222222', orders: 1, lastSeen: '2026-03-07T20:39:00.000Z' },
  ]);
});

test('woocommerce orders export: lines of the same order count once', () => {
  const csv = [
    'Order ID,Billing Phone,Order Date,Item',
    '100,01711111111,2026-01-01 10:00,Belt',
    '100,01711111111,2026-01-01 10:00,Cap',
    '101,01711111111,2026-02-01 10:00,Belt',
  ].join('\n');
  assert.equal(legacyCustomersFromCsv(parseCsvText(csv)).entries[0]?.orders, 2);
});

test('customer report with an Orders column: that number is used, 0 orders skipped', () => {
  const csv = ['Name,Phone,Orders', 'A,01711111111,4', 'B,01822222222,0'].join('\n');
  const r = legacyCustomersFromCsv(parseCsvText(csv));
  assert.deepEqual(
    r.entries.map((e) => [e.phone, e.orders]),
    [['01711111111', 4]],
  );
  assert.equal(r.skipped, 1);
});

test('a file without a phone column is reported', () => {
  assert.equal(
    legacyCustomersFromCsv(parseCsvText('Name,Email\nA,a@example.com')).noPhoneColumn,
    true,
  );
});

test('badge: new on a first order, returning when there are earlier orders anywhere', () => {
  assert.deepEqual(customerBadge({ here: 0, oldSite: 0 }), { returning: false, previous: 0 });
  assert.deepEqual(customerBadge({ here: 1, oldSite: 2 }), { returning: true, previous: 3 });
});
