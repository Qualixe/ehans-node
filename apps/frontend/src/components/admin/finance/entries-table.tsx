'use client';

import type { AccountTransaction } from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { removeEntry } from '@/app/admin/(panel)/accounts/actions';
import { Icon } from '../demo-icon';
import { tk } from '../panel/fmt';
import { Modal, ToastProvider, useToast } from '../panel/panel-ui';
import { ENTRY_TYPE, dayLong, dayShort, entryDesc } from './ac-bits';

/** The demo's entry list (acRows): date, what, account, note, amount, delete. */
export function EntriesTable(props: { entries: AccountTransaction[]; manage: boolean }) {
  return (
    <ToastProvider>
      <Table {...props} />
    </ToastProvider>
  );
}

function Table({ entries, manage }: { entries: AccountTransaction[]; manage: boolean }) {
  const [ask, setAsk] = useState<AccountTransaction | null>(null);
  if (!entries.length) return <div className="empty">Nothing here yet.</div>;
  const right = { textAlign: 'right' } as const;
  return (
    <div className="tbl-wrap">
      <table className="simple st">
        <thead>
          <tr>
            <th>Date</th>
            <th>What</th>
            <th>Account</th>
            <th>Note</th>
            <th style={right}>Amount</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {entries.map((t) => (
            <tr key={t.id}>
              <td className="small" style={{ whiteSpace: 'nowrap' }}>
                {dayShort(t.date)}
              </td>
              <td>
                <b className="small">{entryDesc(t)}</b>
                <div className="small muted">{ENTRY_TYPE[t.type]}</div>
              </td>
              <td className="small">
                {t.type === 'transfer'
                  ? `${t.account.name} → ${t.toAccount?.name ?? ''}`
                  : t.account.name}
              </td>
              <td className="small muted">{t.note ?? ''}</td>
              <td className="num" style={right}>
                <b
                  style={{
                    color:
                      t.type === 'income'
                        ? 'var(--ok)'
                        : t.type === 'transfer'
                          ? 'var(--muted)'
                          : 'var(--ink)',
                  }}
                >
                  {t.type === 'income' ? '+' : t.type === 'transfer' ? '' : '−'}
                  {tk(t.amount)}
                </b>
              </td>
              <td>
                {manage ? (
                  <div className="acts" style={{ justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      className="ibtn sm red"
                      aria-label="Delete"
                      title="Delete"
                      onClick={() => setAsk(t)}
                    >
                      <Icon name="trash" />
                    </button>
                  </div>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {ask ? <DeleteEntry t={ask} onClose={() => setAsk(null)} /> : null}
    </div>
  );
}

/** "Delete this entry?" (demo delAsk). */
export function DeleteEntry({ t, onClose }: { t: AccountTransaction; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [error, setError] = useState('');
  const rows: [string, string][] = [
    ['What', entryDesc(t)],
    ['Date', dayLong(t.date)],
    [
      'Account',
      t.type === 'transfer' ? `${t.account.name} → ${t.toAccount?.name ?? ''}` : t.account.name,
    ],
    ['Amount', tk(t.amount)],
    ...(t.note ? [['Note', t.note] as [string, string]] : []),
  ];
  return (
    <Modal
      title="Delete this entry?"
      size="sm"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn danger-s"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await removeEntry(t.id);
                if (!r.ok) return setError(r.error);
                toast('Entry deleted · balances updated');
                onClose();
                router.refresh();
              })
            }
          >
            <Icon name="trash" />
            Delete entry
          </button>
        </>
      }
    >
      <div className="lw" style={{ padding: 0, textAlign: 'left' }}>
        <p>The balance of {t.account.name} will be updated.</p>
        <div className="dl-box">
          {rows.map(([k, v]) => (
            <div key={k}>
              <span>{k}</span>
              <b className={v.startsWith('৳') ? 'num' : undefined}>{v}</b>
            </div>
          ))}
        </div>
        {error ? (
          <div className="cust-hint" style={{ background: 'var(--bad-soft)', color: 'var(--bad)' }}>
            <Icon name="alert" />
            <span>{error}</span>
          </div>
        ) : (
          <p className="small muted">This can&apos;t be undone.</p>
        )}
      </div>
    </Modal>
  );
}
