'use client';

import { type MetaPurchaseTrigger, NOT_SALE_STATUSES, type PanelOrderRow } from '@ehans/shared';
import { useState } from 'react';
import { Icon } from '../demo-icon';
import { ago, clock } from './panel-ui';

const WAITS_FOR: Record<MetaPurchaseTrigger, string> = {
  placed: 'Sent when the order is placed',
  confirmed: 'Sends when the order is confirmed',
  delivered: 'Sends when the order is delivered',
};

/**
 * Orders table: whether this order's Purchase went to Facebook (Conversions API), with "Send now"
 * for staff who manage orders while it is not sent yet (one Purchase per order, never twice). Shown only while the Conversions API is on.
 */
export function MetaPurchaseLine({
  o,
  trigger,
  manage,
  onSend,
}: {
  o: PanelOrderRow;
  trigger: MetaPurchaseTrigger;
  manage: boolean;
  onSend: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const sale = !NOT_SALE_STATUSES.includes(o.status);
  const sent = o.metaPurchaseSentAt;
  const send = async () => {
    setBusy(true);
    try {
      await onSend();
    } finally {
      setBusy(false);
    }
  };
  return (
    <div
      className="small"
      style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}
      title={
        sent
          ? `Purchase sent to Facebook${o.metaPurchaseBy?.name ? ` by ${o.metaPurchaseBy.name}` : ''} · ${clock(sent)}`
          : WAITS_FOR[trigger]
      }
    >
      <span style={{ width: 13, height: 13, display: 'inline-flex', color: '#1877F2' }}>
        <Icon name="fb" />
      </span>
      {sent ? (
        <span style={{ color: 'var(--ok)', fontWeight: 600 }}>
          ✓ Sent {ago(sent)}
          {o.metaPurchaseBy ? (
            <span className="muted" style={{ fontWeight: 400 }}>
              {' · '}
              {o.metaPurchaseBy.name ? `by ${o.metaPurchaseBy.name}` : 'automatic'}
            </span>
          ) : null}
        </span>
      ) : (
        <span className="muted">{sale ? 'Not sent' : 'Not a sale'}</span>
      )}
      {manage && sale && !sent ? (
        <button
          type="button"
          className="linkbtn"
          disabled={busy}
          aria-busy={busy}
          onClick={() => void send()}
          style={{
            border: 0,
            padding: 0,
            background: 'none',
            color: 'var(--brand)',
            fontWeight: 600,
            cursor: busy ? 'default' : 'pointer',
          }}
        >
          {busy ? 'Sending…' : 'Send now'}
        </button>
      ) : null}
    </div>
  );
}
