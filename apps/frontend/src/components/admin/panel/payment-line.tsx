'use client';

import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUSES,
  type PanelOrderRow,
  type PaymentStatus,
} from '@ehans/shared';
import { Icon } from '../demo-icon';
import { tk, useCopy } from './panel-ui';

/**
 * Online / Send Money payment on an order row: method, status, the TrxID (copy), the wallet it
 * came from, and a link to the order page where staff confirm Send Money or check / refund bKash.
 */
export function PaymentLine({ o }: { o: PanelOrderRow }) {
  const onCopy = useCopy();
  const status = o.paymentStatus as PaymentStatus;
  const color =
    status === 'paid'
      ? 'var(--ok)'
      : status === 'failed' || status === 'cancelled' || status === 'refunded'
        ? 'var(--bad)'
        : 'var(--warn)';
  const method = PAYMENT_METHOD_LABELS[o.payment] ?? o.payment;
  return (
    <div className="small" style={{ marginTop: 4 }}>
      <div className="num" style={{ color, fontWeight: 600 }}>
        {status === 'paid'
          ? `Paid ${tk(o.advance)} with ${method}${o.due ? ` · collect ${tk(o.due)}` : ''}`
          : `${method}: ${PAYMENT_STATUSES[status] ?? o.paymentStatus}${
              o.onlineAmount ? ` · ${tk(o.onlineAmount)}` : ''
            }`}
      </div>
      {o.paymentReference ? (
        <div className="num" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <span className="muted">TrxID</span>
          <b style={{ fontFamily: 'ui-monospace, monospace', letterSpacing: '.02em' }}>
            {o.paymentReference}
          </b>
          <button
            type="button"
            className="ibtn sm"
            title="Copy TrxID"
            aria-label="Copy TrxID"
            onClick={() => onCopy(o.paymentReference!, `Copied TrxID ${o.paymentReference}`)}
          >
            <Icon name="copy" />
          </button>
        </div>
      ) : null}
      {o.paymentAccount ? <div className="muted num">From {o.paymentAccount}</div> : null}
      <a href={`/admin/orders/${o.number}`} style={{ color: 'var(--brand)', fontWeight: 600 }}>
        {status === 'unverified' ? 'Check payment →' : 'Payment details →'}
      </a>
    </div>
  );
}
