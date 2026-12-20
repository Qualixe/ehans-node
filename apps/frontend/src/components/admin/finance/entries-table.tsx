'use client';

import type { AccountTransaction, AccountsPlan, LoanRow, MoneyAccount } from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { removeEntry } from '@/app/admin/(panel)/accounts/actions';
import { Icon } from '../demo-icon';
import { tk } from '../panel/fmt';
import { ToastProvider, useToast } from '../panel/panel-ui';
import { ENTRY_TYPE, dayLong, dayShort, entryDesc } from './ac-bits';
import { DelAsk, ReceiptModal, useLockGuard } from './ac-extras';
import { EntryModal } from './entry-modal';

/** What the edit pop-up needs (accounts to pick, today, the shop's categories). */
export interface EntryEditing {
  accounts: MoneyAccount[];
  today: string;
  plan: AccountsPlan;
  loans?: LoanRow[];
}

/** The demo's entry list (acRows): date, what, account, note, amount, receipt, edit, delete. */
export function EntriesTable(props: {
  entries: AccountTransaction[];
  manage: boolean;
  edit?: EntryEditing;
}) {
  return (
    <ToastProvider>
      <Table {...props} />
    </ToastProvider>
  );
}

function Table({
  entries,
  manage,
  edit,
}: {
  entries: AccountTransaction[];
  manage: boolean;
  edit?: EntryEditing;
}) {
  const [ask, setAsk] = useState<AccountTransaction | null>(null);
  const [editing, setEditing] = useState<AccountTransaction | null>(null);
  const [photo, setPhoto] = useState<AccountTransaction | null>(null);
  const lock = useLockGuard(edit?.today ?? '', edit?.plan);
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
                <div className="acts" style={{ justifyContent: 'flex-end' }}>
                  {t.receipt ? (
                    <button
                      type="button"
                      className="ibtn sm"
                      aria-label="Receipt"
                      title="Receipt"
                      onClick={() => setPhoto(t)}
                    >
                      <Icon name="image" />
                    </button>
                  ) : null}
                  {manage && edit && !t.linked ? (
                    <button
                      type="button"
                      className="ibtn sm"
                      aria-label="Edit"
                      title="Edit"
                      onClick={() => lock.guard(t.date, () => setEditing(t))}
                    >
                      <Icon name="edit" />
                    </button>
                  ) : null}
                  {manage ? (
                    <button
                      type="button"
                      className="ibtn sm red"
                      aria-label="Delete"
                      title="Delete"
                      onClick={() => lock.guard(t.date, () => setAsk(t))}
                    >
                      <Icon name="trash" />
                    </button>
                  ) : null}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {ask ? <DeleteEntry t={ask} onClose={() => setAsk(null)} /> : null}
      {lock.warn}
      {photo ? <ReceiptModal t={photo} onClose={() => setPhoto(null)} /> : null}
      {editing && edit ? (
        <EntryModal
          kind={editing.type}
          entry={editing}
          accounts={edit.accounts.filter((a) => a.isActive)}
          today={edit.today}
          plan={edit.plan}
          lenders={edit.loans?.map((x) => x.name)}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}

/** "Delete this entry?" (demo delAsk). */
export function DeleteEntry({ t, onClose }: { t: AccountTransaction; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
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
    <DelAsk
      title="Delete this entry?"
      text={`The balance of ${t.account.name} will be updated.`}
      rows={rows}
      button="Delete entry"
      onClose={onClose}
      run={async () => {
        const r = await removeEntry(t.id);
        if (!r.ok) return r.error;
        toast('Entry deleted · balances updated');
        onClose();
        router.refresh();
        return null;
      }}
    />
  );
}
