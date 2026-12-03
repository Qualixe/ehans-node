import { advanceFor } from '@ehans/shared';
import { describe, expect, it } from 'vitest';
import { bkashCompleted } from './order-payments.service.js';

describe('bKash payment plans', () => {
  it('asks 50 / 75 / 100 % of the total, rounded up to whole taka', () => {
    expect(advanceFor(1080, 50)).toBe(540);
    expect(advanceFor(1081, 50)).toBe(541);
    expect(advanceFor(1080, 75)).toBe(810);
    expect(advanceFor(1083, 75)).toBe(813);
    expect(advanceFor(1080, 100)).toBe(1080);
  });

  it('counts a payment only when bKash took exactly the amount asked', () => {
    expect(bkashCompleted({ transactionStatus: 'Completed', amount: '540.00' }, 540)).toBe(true);
    expect(bkashCompleted({ transactionStatus: 'Completed', amount: '540.00' }, 1080)).toBe(false);
  });
});
