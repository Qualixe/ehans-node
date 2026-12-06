import { describe, expect, it } from 'vitest';
import { seededShuffle } from './checkout.service.js';

describe('seededShuffle (thank-you offer fallback)', () => {
  const list = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

  it('gives the same order for the same order number', () => {
    expect(seededShuffle(list, 'EH261206ABCDE')).toEqual(seededShuffle(list, 'EH261206ABCDE'));
  });

  it('keeps every item and does not change the input', () => {
    const out = seededShuffle(list, 'EH261206XYZ12');
    expect([...out].sort()).toEqual(list);
    expect(list).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
  });

  it('different orders usually get a different pick', () => {
    const firsts = new Set(
      ['EH1', 'EH2', 'EH3', 'EH4', 'EH5', 'EH6'].map((n) => seededShuffle(list, n)[0]),
    );
    expect(firsts.size).toBeGreaterThan(1);
  });
});
