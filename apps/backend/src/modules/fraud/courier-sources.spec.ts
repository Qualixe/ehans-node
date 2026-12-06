import { describe, expect, it } from 'vitest';
import {
  parsePathaoSuccess,
  parseSteadfastScore,
  UnreadableCheckError,
} from './courier-sources.js';

describe('Steadfast fraud score', () => {
  it('uses the counts when Steadfast gives them', () => {
    const r = parseSteadfastScore({
      delivery_ratio: 80,
      delivered_count: 8,
      cancelled_count: 2,
      volume_range: '10',
    });
    expect(r).toMatchObject({
      totalParcels: 10,
      successParcels: 8,
      cancelledParcels: 2,
      successRatio: 80,
    });
    expect(r.couriers).toEqual([{ name: 'Steadfast', total: 10, success: 8, cancelled: 2 }]);
  });

  it('falls back to the volume range (lower bound) and the ratio', () => {
    const r = parseSteadfastScore({
      delivery_ratio: 50,
      delivered_count: null,
      cancelled_count: null,
      volume_range: '2',
    });
    expect(r).toMatchObject({
      totalParcels: 2,
      successParcels: 1,
      cancelledParcels: 1,
      successRatio: 50,
    });
    expect(parseSteadfastScore({ delivery_ratio: 75, volume_range: '20-50' }).totalParcels).toBe(
      20,
    );
  });

  it('a number with no record is new; a quota error is an error', () => {
    expect(
      parseSteadfastScore({ delivery_ratio: null, volume_range: '0' }).successRatio,
    ).toBeNull();
    expect(() => parseSteadfastScore({ error: 'Rate limit exceeded.' })).toThrow(
      UnreadableCheckError,
    );
  });
});

describe('Pathao customer success', () => {
  it('reads counts under data.customer', () => {
    const r = parsePathaoSuccess({
      data: { customer: { successful_delivery: 9, total_delivery: 12 } },
    });
    expect(r).toMatchObject({
      totalParcels: 12,
      successParcels: 9,
      cancelledParcels: 3,
      successRatio: 75,
    });
  });

  it('reads counts directly under data', () => {
    expect(parsePathaoSuccess({ data: { success: 4, total: 4 } }).successRatio).toBe(100);
  });

  it('refuses a rating-only answer instead of inventing counts', () => {
    expect(() => parsePathaoSuccess({ data: { customer_rating: 'good_customer' } })).toThrow(
      /rating/,
    );
    expect(() => parsePathaoSuccess({ data: {} })).toThrow(/cannot read/);
  });
});
