'use client';

import {
  META_PURCHASE_STATUSES,
  type MetaPurchaseTrigger,
  NOT_SALE_STATUSES,
  ORDER_STATUS_LABELS,
  ORDER_STATUSES,
  type OrderStatusName,
  type PanelOrderRow,
} from '@ehans/shared';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import { Icon } from '../demo-icon';
import { clock, Modal } from './panel-ui';

const SENDS_WHEN: Record<MetaPurchaseTrigger, string> = {
  placed: 'It is sent when the order is placed.',
  confirmed: 'It is sent automatically when the order is confirmed.',
  delivered: 'It is sent automatically when the order is delivered.',
};

/**
 * Orders list: change one order's status, with the order's Facebook Purchase event (Conversions
 * API): sent or not, and "Send Purchase now" while it is not sent (one per order).
 */
export function StatusModal({
  order,
  trigger,
  onClose,
  onChange,
  onSendPurchase,
}: {
  order: PanelOrderRow;
  /** null = the Conversions API is off */
  trigger: MetaPurchaseTrigger | null;
  onClose: () => void;
  onChange: (status: OrderStatusName) => Promise<void>;
  onSendPurchase: () => Promise<boolean>;
}) {
  const [status, setStatus] = useState<OrderStatusName>(order.status);
  const [sentNow, setSentNow] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [sending, startSend] = useTransition();
  const sent = sentNow ?? order.metaPurchaseSentAt;
  const sale = !NOT_SALE_STATUSES.includes(order.status);
  const willSend =
    !!trigger &&
    trigger !== 'placed' &&
    !sent &&
    status !== order.status &&
    META_PURCHASE_STATUSES[trigger].includes(status);

  return (
    <Modal
      title="Change order status"
      subtitle={`#${order.number} · ${order.customerName}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={pending || status === order.status}
            onClick={() =>
              start(async () => {
                await onChange(status);
              })
            }
          >
            {pending ? 'Saving…' : 'Change status'}
          </button>
        </>
      }
    >
      <label className="fl">
        Status
        <select
          className="inp"
          value={status}
          disabled={pending}
          onChange={(e) => setStatus(e.target.value as OrderStatusName)}
        >
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {ORDER_STATUS_LABELS[s]}
              {s === order.status ? ' (now)' : ''}
            </option>
          ))}
        </select>
      </label>

      <div className="card" style={{ padding: 14, marginTop: 14, boxShadow: 'none' }}>
        <div className="row" style={{ gap: 8, alignItems: 'center', marginBottom: 6 }}>
          <span style={{ width: 16, height: 16, display: 'inline-flex', color: '#1877F2' }}>
            <Icon name="fb" />
          </span>
          <b>Purchase event (Facebook)</b>
        </div>
        {!trigger ? (
          <p className="small muted" style={{ margin: 0 }}>
            The Conversions API is off, so purchases are only counted by the browser pixel.{' '}
            <Link href="/admin/settings/tracking">Turn it on in Tracking &amp; pixels →</Link>
          </p>
        ) : sent ? (
          <p className="small" style={{ margin: 0, color: 'var(--ok)', fontWeight: 600 }}>
            ✓ Sent to Facebook · {clock(sent)}
            {!sentNow && order.metaPurchaseBy ? (
              <span className="muted" style={{ fontWeight: 400 }}>
                {' · '}
                {order.metaPurchaseBy.name ? `by ${order.metaPurchaseBy.name}` : 'automatic'}
              </span>
            ) : null}
          </p>
        ) : !sale ? (
          <p className="small muted" style={{ margin: 0 }}>
            Not sent: {ORDER_STATUS_LABELS[order.status].toLowerCase()} orders are not sales.
          </p>
        ) : (
          <>
            <p className="small muted" style={{ margin: '0 0 10px' }}>
              This order&rsquo;s purchase has not been sent yet. {SENDS_WHEN[trigger]}
              {willSend
                ? ` Changing it to ${ORDER_STATUS_LABELS[status]} sends it.`
                : ' You can send it now (once per order).'}
            </p>
            <div className="row" style={{ gap: 8 }}>
              <button
                type="button"
                className="btn sm primary"
                disabled={sending || pending}
                onClick={() =>
                  startSend(async () => {
                    if (await onSendPurchase()) setSentNow(new Date().toISOString());
                  })
                }
              >
                {sending ? 'Sending…' : 'Send Purchase now'}
              </button>
              <Link className="btn sm" href="/admin/settings/tracking">
                Event delay settings
              </Link>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
