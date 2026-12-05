'use client';

import { type OrderPaymentInfo, PAYMENT_METHOD_LABELS, PAYMENT_STATUSES } from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import {
  checkOrderPayment,
  confirmManualPayment,
  refundOrderPayment,
} from '@/app/admin/(panel)/settings/payments/actions';

const TONE: Record<string, string> = {
  paid: 'bg-emerald-500/10 text-emerald-400 ring-emerald-500/30',
  refunded: 'bg-slate-500/10 text-slate-400 ring-slate-500/30',
  pending: 'bg-amber-500/10 text-amber-300 ring-amber-500/30',
  processing: 'bg-amber-500/10 text-amber-300 ring-amber-500/30',
  unverified: 'bg-amber-500/10 text-amber-300 ring-amber-500/30',
};

/**
 * Order page: the online payment as recorded, "Check with …" and (bKash) a refund; for Send
 * Money, the TrxID the shopper typed and "Money received" / "Not received".
 */
export function PaymentBox({
  number,
  initial,
  manage,
}: {
  number: string;
  initial: OrderPaymentInfo;
  manage: boolean;
}) {
  const router = useRouter();
  const [info, setInfo] = useState(initial);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [refunding, setRefunding] = useState(false);
  const [reason, setReason] = useState('');
  const [pending, start] = useTransition();
  const status = info.status;
  const gateway = PAYMENT_METHOD_LABELS[info.method] ?? info.method;

  const run = (fn: () => ReturnType<typeof checkOrderPayment>) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) return setMessage({ ok: false, text: r.errors.join(' ') });
      setInfo(r.data.info);
      setMessage({ ok: true, text: r.data.message });
      setRefunding(false);
      router.refresh();
    });

  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-slate-200">{gateway}</span>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${
            TONE[status ?? ''] ?? 'bg-red-500/10 text-red-400 ring-red-500/30'
          }`}
        >
          {status ? PAYMENT_STATUSES[status] : 'Not started'}
        </span>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        <dt className="text-slate-500">TrxID</dt>
        <dd className="font-mono text-slate-200">{info.trxId ?? '—'}</dd>
        {info.canConfirm ? (
          <>
            <dt className="text-slate-500">Amount</dt>
            <dd className="font-mono text-slate-200">
              {info.amount !== null ? `৳${info.amount.toLocaleString('en-US')}` : '—'}
            </dd>
          </>
        ) : (
          <>
            <dt className="text-slate-500">Paid from</dt>
            <dd className="font-mono text-slate-200">{info.account ?? '—'}</dd>
            <dt className="text-slate-500">Payment ID</dt>
            <dd className="font-mono break-all text-slate-400">{info.paymentId ?? '—'}</dd>
          </>
        )}
      </dl>
      {info.canConfirm && status === 'unverified' ? (
        <p className="text-xs text-slate-400">
          Find this TrxID in the {gateway.replace(/ \(.*\)$/, '')} app before confirming the order.
        </p>
      ) : null}
      {manage ? (
        <div className="flex flex-wrap gap-2">
          {info.canConfirm && status !== 'paid' ? (
            <button
              type="button"
              className="admin-btn-primary h-8 px-3 text-xs"
              disabled={pending}
              onClick={() => run(() => confirmManualPayment(number, true))}
            >
              Money received
            </button>
          ) : null}
          {info.canConfirm && status !== 'failed' ? (
            <button
              type="button"
              className="admin-btn-secondary h-8 px-3 text-xs text-red-400"
              disabled={pending}
              onClick={() => run(() => confirmManualPayment(number, false))}
            >
              Not received
            </button>
          ) : null}
          {info.canCheck ? (
            <button
              type="button"
              className="admin-btn-secondary h-8 px-3 text-xs"
              disabled={pending}
              onClick={() => run(() => checkOrderPayment(number))}
            >
              Check with {gateway.replace(/ \(.*\)$/, '')}
            </button>
          ) : null}
          {info.canRefund && !refunding ? (
            <button
              type="button"
              className="admin-btn-secondary h-8 px-3 text-xs text-red-400"
              disabled={pending}
              onClick={() => setRefunding(true)}
            >
              Refund…
            </button>
          ) : null}
        </div>
      ) : null}
      {refunding ? (
        <div className="space-y-2 rounded-lg border border-red-500/30 p-3">
          <p className="text-xs text-slate-300">
            Refunds the amount paid on bKash to the customer. This can&apos;t be undone. The
            order&apos;s status is not changed.
          </p>
          <input
            className="admin-input"
            maxLength={200}
            placeholder="Reason (shown to bKash and in the order history)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <div className="flex gap-2">
            <button
              type="button"
              className="admin-btn-danger h-8 px-3 text-xs"
              disabled={pending || !reason.trim()}
              onClick={() => run(() => refundOrderPayment(number, reason))}
            >
              {pending ? 'Refunding…' : 'Refund now'}
            </button>
            <button
              type="button"
              className="admin-btn-secondary h-8 px-3 text-xs"
              disabled={pending}
              onClick={() => setRefunding(false)}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}
      {message ? (
        <p className={`text-xs ${message.ok ? 'text-emerald-400' : 'text-red-400'}`}>
          {message.text}
        </p>
      ) : null}
    </div>
  );
}
