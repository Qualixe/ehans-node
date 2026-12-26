'use client';

import {
  LEGACY_IMPORT_CHUNK,
  LEGACY_IMPORT_MAX_BYTES,
  type LegacyCustomersSummary,
  legacyCustomersFromCsv,
  parseCsvText,
} from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { clearLegacyCustomers, importLegacyCustomers } from '@/app/admin/(panel)/customers/actions';
import { Icon } from '@/components/admin/demo-icon';

const n = (v: number) => v.toLocaleString('en-US');

/**
 * Customers → Import old customers: the old website's (WooCommerce) users, orders or customers
 * CSV is read here in the browser; only each mobile number, its order count and its newest date
 * go to the API, in batches. The order table then marks first-time and returning customers.
 */
export function LegacyCustomersImport({
  summary,
  manage,
}: {
  summary: LegacyCustomersSummary;
  manage: boolean;
}) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const importFile = async (file: File) => {
    setMessage(null);
    if (file.size > LEGACY_IMPORT_MAX_BYTES)
      return setMessage({ ok: false, text: 'That file is too big (30 MB at most).' });
    setBusy(true);
    try {
      setProgress('Reading the file…');
      const read = legacyCustomersFromCsv(parseCsvText(await file.text()));
      if (read.noPhoneColumn)
        return setMessage({ ok: false, text: 'That file has no Phone column.' });
      if (!read.entries.length)
        return setMessage({ ok: false, text: 'No mobile numbers found in that file.' });
      let saved = 0;
      for (let i = 0; i < read.entries.length; i += LEGACY_IMPORT_CHUNK) {
        setProgress(`Saving ${n(saved)} of ${n(read.entries.length)} numbers…`);
        const r = await importLegacyCustomers(read.entries.slice(i, i + LEGACY_IMPORT_CHUNK));
        if (!r.ok) {
          router.refresh();
          return setMessage({
            ok: false,
            text: `${r.error} ${n(saved)} numbers were saved before it stopped; import the file again to finish.`,
          });
        }
        saved += r.data.saved;
      }
      const extra = [
        read.invalid ? `${n(read.invalid)} rows without a valid number` : '',
        read.skipped ? `${n(read.skipped)} staff accounts or customers with no orders` : '',
      ].filter(Boolean);
      setMessage({
        ok: true,
        text: `${n(saved)} numbers saved from ${n(read.rows)} rows.${extra.length ? ` Skipped: ${extra.join(', ')}.` : ''}`,
      });
      router.refresh();
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const clear = async () => {
    if (!window.confirm('Remove every imported old-website number? Orders keep their own history.'))
      return;
    setBusy(true);
    setMessage(null);
    const r = await clearLegacyCustomers();
    setBusy(false);
    setMessage(
      r.ok
        ? { ok: true, text: `${n(r.data.removed)} numbers removed.` }
        : { ok: false, text: r.error },
    );
    router.refresh();
  };

  return (
    <div className="card" style={{ marginBottom: 16, padding: 14 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
        <div style={{ marginRight: 'auto', minWidth: 220 }}>
          <b>Old website customers</b>
          <div className="small muted">
            {summary.numbers
              ? `${n(summary.numbers)} numbers imported (${n(summary.orders)} orders)${
                  summary.updatedAt
                    ? ` · last import ${new Date(summary.updatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Dhaka' })}`
                    : ''
                }. Orders from these numbers show “Returning”.`
              : 'Import the old website’s customers CSV (WooCommerce users or orders export) so orders from them show “Returning” instead of “New”.'}
          </div>
        </div>
        {manage ? (
          <>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) void importFile(f);
              }}
            />
            <button
              type="button"
              className="btn sm"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
              title="Only the mobile number and order count of each row are saved: no names, emails or addresses"
            >
              <Icon name="upload" />
              {busy && progress ? progress : 'Import old customers (CSV)'}
            </button>
            {summary.numbers ? (
              <button type="button" className="btn sm" disabled={busy} onClick={() => void clear()}>
                Remove all
              </button>
            ) : null}
          </>
        ) : null}
      </div>
      {message ? (
        <div
          className="small"
          role="status"
          style={{ marginTop: 10, color: message.ok ? 'var(--ok)' : 'var(--bad)' }}
        >
          {message.text}
        </div>
      ) : null}
    </div>
  );
}
