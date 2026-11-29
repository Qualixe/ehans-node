'use client';

import { SMS_LIMITS, type SmsLogRow, smsParts } from '@ehans/shared';
import { startTransition, useCallback, useEffect, useState, useTransition } from 'react';
import { getOrderSms, sendOrderSms } from '@/app/admin/(panel)/settings/sms/actions';

const KIND: Record<string, string> = {
  placed: 'Order placed',
  confirmed: 'Confirmed',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  manual: 'Manual',
  test: 'Test',
};

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', {
    timeZone: 'Asia/Dhaka',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });

/** Characters and SMS parts, so staff see what a message costs before sending. */
export function SmsCounter({ text }: { text: string }) {
  const { unicode, parts, length } = smsParts(text);
  return (
    <span className="text-xs text-slate-500">
      {length} characters · {parts} SMS{parts === 1 ? '' : ' parts'}
      {unicode ? ' · Bangla/Unicode (70 per SMS)' : ''}
    </span>
  );
}

/** An order's SMS history and a message to the customer (order popup and order page). */
export function SmsBox({
  number,
  phone,
  manage,
}: {
  number: string;
  phone: string;
  manage: boolean;
}) {
  const [rows, setRows] = useState<SmsLogRow[] | null>(null);
  const [text, setText] = useState('');
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const load = useCallback(
    () =>
      getOrderSms(number).then((r) => {
        setRows(r.ok ? r.data : []);
      }),
    [number],
  );
  useEffect(() => {
    void load();
  }, [load]);

  const send = () => {
    if (!text.trim()) return setStatus({ ok: false, text: 'Type a message first.' });
    setStatus(null);
    start(async () => {
      const r = await sendOrderSms(number, phone, text);
      // refresh the history first, so the result and the new row appear together
      await load();
      startTransition(() => {
        if (!r.ok) setStatus({ ok: false, text: r.errors.join(' ') });
        else if (!r.data.ok)
          setStatus({ ok: false, text: r.data.error ?? 'The SMS was not sent.' });
        else {
          setStatus({ ok: true, text: `SMS sent to ${phone}.` });
          setText('');
        }
      });
    });
  };

  return (
    <div className="flex flex-col gap-4">
      {manage ? (
        <div className="space-y-2">
          <textarea
            className="admin-input"
            rows={3}
            maxLength={SMS_LIMITS.text}
            placeholder="Message to the customer"
            aria-label="SMS message"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SmsCounter text={text} />
            <button
              type="button"
              className="admin-btn-primary"
              disabled={pending}
              aria-busy={pending}
              onClick={send}
            >
              {pending ? 'Sending…' : 'Send SMS'}
            </button>
          </div>
          {status ? (
            <p
              className={`text-sm ${status.ok ? 'text-emerald-400' : 'text-red-400'}`}
              role="status"
            >
              {status.text}
            </p>
          ) : null}
        </div>
      ) : null}
      <div>
        <p className="admin-label">Sent to this order</p>
        {rows === null ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : rows.length ? (
          <ul className="space-y-2.5 text-sm">
            {rows.map((r) => (
              <li key={r.id} className="rounded-lg p-3 ring-1 ring-ink-600">
                <p className="text-slate-200">{r.body}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {KIND[r.kind] ?? r.kind} · {when(r.createdAt)}
                  {r.sentByName ? ` · ${r.sentByName}` : ''} ·{' '}
                  {r.ok ? (
                    <span className="text-emerald-400">Sent</span>
                  ) : (
                    <span className="text-red-400">Failed: {r.error}</span>
                  )}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-500">No SMS yet.</p>
        )}
      </div>
    </div>
  );
}
