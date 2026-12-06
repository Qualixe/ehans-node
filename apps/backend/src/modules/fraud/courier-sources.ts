import type { ParsedCheck } from './bd-courier.js';

/**
 * A customer's delivery record from a courier's own merchant API, read into the same shape as
 * BD Courier's (so every screen keeps working):
 *  - Steadfast: GET /fraud_check/score/{phone} (merchant API keys) → { delivery_ratio,
 *    cancellation_ratio, return_ratio, volume_band, volume_range, delivered_count,
 *    cancelled_count, total_reports, … }. Ratios are percentages; counts may be null, then the
 *    volume range ("2", "10-20") is the best number of parcels we get.
 *  - Pathao: the merchant API's customer success endpoint (no public documentation; the shape
 *    has changed over time): counts under data.customer.* or data.*, else only a rating such as
 *    "good_customer". With only a rating we can't report parcels, so the read fails clearly.
 */

type Row = Record<string, unknown>;
const obj = (v: unknown): Row =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Row) : {};
const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const first = (rows: Row[], keys: string[]): number | null => {
  for (const row of rows) {
    for (const k of keys) {
      const n = num(row[k]);
      if (n !== null) return n;
    }
  }
  return null;
};

export class UnreadableCheckError extends Error {}

export function parseSteadfastScore(json: unknown): ParsedCheck {
  const b = obj(json);
  if (typeof b.error === 'string' && b.error) throw new UnreadableCheckError(b.error);
  const ratio = num(b.delivery_ratio);
  const delivered = num(b.delivered_count);
  const cancelled = num(b.cancelled_count);
  // the volume range: "2" or "10-20" (we take the lower bound: never more parcels than known)
  const range =
    typeof b.volume_range === 'string' || typeof b.volume_range === 'number'
      ? String(b.volume_range)
      : '';
  const fromRange = /^(\d+)/.exec(range.trim());
  let total =
    delivered !== null && cancelled !== null
      ? delivered + cancelled
      : fromRange
        ? Number(fromRange[1])
        : 0;
  if (ratio === null && total === 0) {
    return {
      totalParcels: 0,
      successParcels: 0,
      cancelledParcels: 0,
      successRatio: null,
      couriers: [],
    };
  }
  if (ratio === null && delivered === null) {
    throw new UnreadableCheckError('Steadfast answered without a delivery record.');
  }
  total = Math.max(0, Math.round(total));
  const success = delivered ?? Math.round((total * (ratio ?? 0)) / 100);
  const cancel = cancelled ?? Math.max(0, total - success);
  const successRatio =
    ratio !== null ? Math.round(ratio) : total ? Math.round((success / total) * 100) : null;
  return {
    totalParcels: total,
    successParcels: success,
    cancelledParcels: cancel,
    successRatio,
    couriers: total ? [{ name: 'Steadfast', total, success, cancelled: cancel }] : [],
  };
}

export function parsePathaoSuccess(json: unknown): ParsedCheck {
  const payload = obj(obj(json).data);
  const inner = obj(payload.data);
  const rows = [obj(payload.customer), payload, obj(inner.customer), inner];
  const success = first(rows, [
    'successful_delivery',
    'successful_deliveries',
    'success',
    'delivered',
    'total_delivered',
  ]);
  const total = first(rows, [
    'total_delivery',
    'total_deliveries',
    'total',
    'total_parcel',
    'total_order',
  ]);
  if (success === null && total === null) {
    const rating = [payload.customer_rating, obj(payload.customer).rating].find(
      (r) => typeof r === 'string',
    );
    throw new UnreadableCheckError(
      rating
        ? `Pathao only gives a rating ("${String(rating)}") for this account, not parcel counts.`
        : 'Pathao answered in a format we cannot read.',
    );
  }
  const t = Math.max(0, Math.round(total ?? success ?? 0));
  const s = Math.max(0, Math.round(success ?? 0));
  const c = Math.max(0, t - s);
  return {
    totalParcels: t,
    successParcels: s,
    cancelledParcels: c,
    successRatio: t ? Math.round((s / t) * 100) : null,
    couriers: t ? [{ name: 'Pathao', total: t, success: s, cancelled: c }] : [],
  };
}
