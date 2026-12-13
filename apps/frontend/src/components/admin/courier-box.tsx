'use client';

import type { AdminOrderDetail } from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { syncCourier } from '@/app/admin/(panel)/orders/panel-actions';
import { money } from '@/lib/admin/format';

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', {
    timeZone: 'Asia/Dhaka',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });

// not_found = the courier no longer has the parcel (deleted in its panel; remove the booking from the orders list menu)
const statusText = (s: string) =>
  s === 'not_found' ? 'Not found at the courier (deleted?)' : s.replace(/_/g, ' ');

/**
 * The parcel booked through Couriers: courier, consignment, tracking link and the courier's
 * status (kept up to date by the courier's webhook; "Check now" asks the courier at once).
 */
export function CourierBox({
  number,
  shipment,
}: {
  number: string;
  shipment: NonNullable<AdminOrderDetail['shipment']>;
}) {
  const router = useRouter();
  const [checking, startChecking] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const check = () =>
    startChecking(async () => {
      const r = await syncCourier(number);
      setMessage(
        r.ok
          ? { ok: true, text: `Courier status: ${statusText(r.data.courierStatus)}` }
          : { ok: false, text: r.error },
      );
      if (r.ok) router.refresh();
    });

  return (
    <div className="space-y-3 text-sm">
      <dl className="space-y-2">
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500">Courier</dt>
          <dd className="font-semibold text-fg">{shipment.name}</dd>
        </div>
        {shipment.consignmentId ? (
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">Consignment</dt>
            <dd className="font-mono text-slate-200">{shipment.consignmentId}</dd>
          </div>
        ) : null}
        {shipment.trackingCode ? (
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">Tracking</dt>
            <dd className="font-mono text-slate-200">
              {shipment.trackingUrl ? (
                <a
                  href={shipment.trackingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-400 hover:underline"
                >
                  {shipment.trackingCode} ↗
                </a>
              ) : (
                shipment.trackingCode
              )}
            </dd>
          </div>
        ) : null}
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500">Courier status</dt>
          <dd className="font-semibold capitalize text-fg">
            {shipment.status ? statusText(shipment.status) : 'Not reported yet'}
          </dd>
        </div>
        {shipment.fee !== null ? (
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">Courier charge</dt>
            <dd className="text-slate-200">{money(shipment.fee)}</dd>
          </div>
        ) : null}
      </dl>
      <button
        type="button"
        className="admin-btn-secondary w-full"
        disabled={checking}
        onClick={check}
      >
        {checking ? 'Checking…' : 'Check status now'}
      </button>
      {message ? (
        <p
          className={message.ok ? 'text-xs text-emerald-500' : 'text-xs text-red-400'}
          role="status"
        >
          {message.text}
        </p>
      ) : (
        <p className="text-xs text-slate-500">
          Updates by itself when the courier&apos;s webhook is connected (Couriers → Setup).
        </p>
      )}
    </div>
  );
}

/** What happened to the order, newest first (order_events). */
export function OrderHistory({ history }: { history: AdminOrderDetail['history'] }) {
  if (!history.length) return <p className="text-sm text-slate-500">Nothing recorded yet.</p>;
  return (
    <ol className="space-y-3 text-sm">
      {history.map((e, i) => (
        <li key={`${e.at}-${i}`} className="border-l-2 border-ink-600 pl-3">
          <p className="text-slate-200">{e.text}</p>
          <p className="text-xs text-slate-500">
            {when(e.at)}
            {e.by ? ` · ${e.by}` : ''}
          </p>
        </li>
      ))}
    </ol>
  );
}
