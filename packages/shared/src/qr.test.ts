import assert from 'node:assert/strict';
import { test } from 'node:test';
import { qrMatrix, rsRemainder } from './qr.ts';

test('Reed–Solomon matches the "HELLO WORLD" 1-M worked example', () => {
  const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
  assert.deepEqual(rsRemainder(data, 10), [196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
});

test('finder patterns, timing and format bits (level M) are in place', () => {
  const m = qrMatrix('329950612')!;
  assert.equal(m.length, 21); // version 1
  const row = (y: number, from: number, to: number) =>
    m[y]!.slice(from, to)
      .map((d) => (d ? 1 : 0))
      .join('');
  assert.equal(row(0, 0, 7), '1111111');
  assert.equal(row(2, 0, 7), '1011101');
  assert.equal(row(6, 8, 13), '10101'); // timing
  // format bits read from the top-left copy (bits 14..0) are one of the 8 level-M strings
  const n = m.length;
  const at = (x: number, y: number) => (m[y]![x] ? 1 : 0);
  const bits: number[] = [];
  for (let i = 0; i <= 5; i++) bits[i] = at(8, i);
  bits[6] = at(8, 7);
  bits[7] = at(8, 8);
  bits[8] = at(7, 8);
  for (let i = 9; i < 15; i++) bits[i] = at(14 - i, 8);
  const format = bits.reverse().join('');
  const levelM = [
    '101010000010010',
    '101000100100101',
    '101111001111100',
    '101101101001011',
    '100010111111001',
    '100000011001110',
    '100111110010111',
    '100101010100000',
  ];
  assert.ok(levelM.includes(format), format);
  // the second copy matches
  const second: number[] = [];
  for (let i = 0; i < 8; i++) second[i] = at(n - 1 - i, 8);
  for (let i = 8; i < 15; i++) second[i] = at(8, n - 15 + i);
  assert.equal(second.reverse().join(''), format);
  assert.equal(at(8, n - 8), 1); // dark module
});

test('grows the version with the text and refuses what does not fit', () => {
  assert.equal(qrMatrix('EH261207AB12C-1234567890')!.length, 25); // version 2
  assert.equal(qrMatrix('x'.repeat(200))!.length, 57); // version 10
  assert.equal(qrMatrix('x'.repeat(300)), null);
});
