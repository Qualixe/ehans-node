import { describe, expect, it } from 'vitest';
import { bundleTitleOf } from './catalog-checkout.service.js';

describe('bundleTitleOf (the bundle name kept on an order line)', () => {
  const three = { quantity: 3, title: '3 Pcs মাউস ট্র্যাপ' };

  it('names the offer for one pack, and the packs for more', () => {
    expect(bundleTitleOf(three, 3)).toBe('3 Pcs মাউস ট্র্যাপ');
    expect(bundleTitleOf(three, 6)).toBe('3 Pcs মাউস ট্র্যাপ × 2');
    expect(bundleTitleOf({ quantity: 1, title: '1 Pcs বেল্ট' }, 1)).toBe('1 Pcs বেল্ট');
  });

  it('gives no name when the pieces are not whole packs or the offer has none', () => {
    expect(bundleTitleOf(three, 4)).toBeNull();
    expect(bundleTitleOf({ quantity: 3, title: '  ' }, 3)).toBeNull();
    expect(bundleTitleOf({ quantity: 3, title: null }, 3)).toBeNull();
  });
});
