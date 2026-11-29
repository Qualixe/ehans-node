import type { AccountTransaction } from '@ehans/shared';
import { DeleteButton } from './feedback';
import { money } from '@/lib/admin/format';

const TYPE_STYLE = {
  income: ['Income', 'text-emerald-400'],
  expense: ['Expense', 'text-rose-400'],
  transfer: ['Transfer', 'text-slate-300'],
} as const;

export const dayLabel = (day: string) =>
  new Date(`${day}T06:00:00Z`).toLocaleDateString('en-GB', {
    timeZone: 'Asia/Dhaka',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

/** Accounts entries (overview "Recent" and the Transactions list). */
export function TransactionsTable({
  items,
  onDelete,
  empty = 'Nothing recorded yet.',
}: {
  items: AccountTransaction[];
  /** server action per row; omitted = read only */
  onDelete?: (id: string) => () => Promise<void>;
  empty?: string;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="admin-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Type</th>
            <th>Category</th>
            <th>Account</th>
            <th>Note</th>
            <th className="text-right">Amount</th>
            {onDelete ? <th className="w-10"></th> : null}
          </tr>
        </thead>
        <tbody>
          {items.length ? (
            items.map((t) => {
              const [label, color] = TYPE_STYLE[t.type];
              return (
                <tr key={t.id}>
                  <td className="whitespace-nowrap text-slate-300">{dayLabel(t.date)}</td>
                  <td className={`font-semibold ${color}`}>{label}</td>
                  <td className="text-slate-300">{t.categoryLabel}</td>
                  <td className="whitespace-nowrap text-slate-300">
                    {t.account.name}
                    {t.toAccount ? ` → ${t.toAccount.name}` : ''}
                  </td>
                  <td className="max-w-xs text-sm text-slate-400">
                    {t.note}
                    {t.createdBy ? (
                      <span className="block text-xs text-slate-500">by {t.createdBy}</span>
                    ) : null}
                  </td>
                  <td
                    className={`whitespace-nowrap text-right font-semibold tabular-nums ${color}`}
                  >
                    {t.type === 'expense' ? '−' : t.type === 'income' ? '+' : ''}
                    {money(t.amount)}
                  </td>
                  {onDelete ? (
                    <td>
                      <DeleteButton
                        action={onDelete(t.id)}
                        iconOnly
                        confirm={`Delete this ${label.toLowerCase()} of ${money(t.amount)}?`}
                      />
                    </td>
                  ) : null}
                </tr>
              );
            })
          ) : (
            <tr>
              <td colSpan={onDelete ? 7 : 6} className="py-10 text-center text-slate-500">
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
