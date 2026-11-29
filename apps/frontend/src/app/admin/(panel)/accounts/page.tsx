import { type AccountsOverview, MONEY_ACCOUNT_KIND_LABELS, canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { DeleteButton, ReadOnlyNotice } from '@/components/admin/feedback';
import { AdminIcon } from '@/components/admin/icon';
import { TransactionsTable } from '@/components/admin/transactions-table';
import { PageHeader } from '@/components/admin/ui';
import { money } from '@/lib/admin/format';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { deleteMoneyAccount, deleteTransaction } from './actions';

export const metadata: Metadata = { title: 'Accounts' };

/** Accounts → Overview: balances, this month, recent entries. */
export default async function AccountsPage() {
  const [user, o] = await Promise.all([
    getCurrentAdmin(),
    adminApi<AccountsOverview>('/accounts/overview'),
  ]);
  const manage = canManage(user, 'accounts');

  return (
    <>
      {manage ? null : <ReadOnlyNotice />}
      <PageHeader
        title="Accounts"
        description="Where your money is, and what came in and went out."
      >
        {manage ? (
          <>
            <Link href="/admin/accounts/new?type=income" className="admin-btn-secondary">
              <AdminIcon name="plus" className="size-4" /> Income
            </Link>
            <Link href="/admin/accounts/new?type=expense" className="admin-btn-primary">
              <AdminIcon name="plus" className="size-4" /> Expense
            </Link>
          </>
        ) : null}
      </PageHeader>

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="admin-card p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Total balance
          </p>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-fg">{money(o.total)}</p>
          <p className="mt-1 text-xs text-slate-500">across accounts in use</p>
        </div>
        <div className="admin-card p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Income · {o.month.label}
          </p>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-emerald-400">
            {money(o.month.income)}
          </p>
        </div>
        <div className="admin-card p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Expenses · {o.month.label}
          </p>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-rose-400">
            {money(o.month.expense)}
          </p>
          {o.month.expense !== o.month.plExpense ? (
            <p className="mt-1 text-xs text-slate-500">
              {money(o.month.plExpense)} counts in profit
            </p>
          ) : null}
        </div>
        <Link
          href="/admin/accounts/profit-loss"
          className="admin-card block p-5 hover:ring-blue-500/40"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Profit & loss
          </p>
          <p className="mt-2 text-sm text-slate-300">
            Order profit minus your expenses, by month or period →
          </p>
        </Link>
      </div>

      <section className="admin-card mb-6 overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-ink-700 px-5 py-4">
          <h2 className="font-bold text-fg">Money accounts</h2>
          {manage ? (
            <Link href="/admin/accounts/money/new" className="admin-btn-secondary text-xs">
              <AdminIcon name="plus" className="size-4" /> Add account
            </Link>
          ) : null}
        </div>
        {o.accounts.length ? (
          <div className="grid gap-px bg-ink-700 sm:grid-cols-2 xl:grid-cols-3">
            {o.accounts.map((a) => (
              <div key={a.id} className={`bg-ink-900 p-5 ${a.isActive ? '' : 'opacity-60'}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-fg">{a.name}</p>
                    <p className="text-xs text-slate-500">
                      {MONEY_ACCOUNT_KIND_LABELS[a.kind]}
                      {a.note ? ` · ${a.note}` : ''}
                      {a.isActive ? '' : ' · not in use'}
                    </p>
                  </div>
                  {manage ? (
                    <div className="flex shrink-0 items-center gap-1">
                      <Link
                        href={`/admin/accounts/money/${a.id}/edit`}
                        className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-ink-700 hover:text-fg"
                        title="Edit"
                      >
                        <AdminIcon name="edit" className="size-4" />
                      </Link>
                      {a.transactions === 0 ? (
                        <DeleteButton
                          action={deleteMoneyAccount.bind(null, a.id)}
                          iconOnly
                          confirm={`Delete the account “${a.name}”?`}
                        />
                      ) : null}
                    </div>
                  ) : null}
                </div>
                <p
                  className={`mt-3 text-xl font-extrabold tabular-nums ${a.balance < 0 ? 'text-rose-400' : 'text-fg'}`}
                >
                  {money(a.balance)}
                </p>
                <Link
                  href={`/admin/accounts/transactions?accountId=${a.id}`}
                  className="text-xs text-slate-400 hover:text-blue-300"
                >
                  {a.transactions} {a.transactions === 1 ? 'entry' : 'entries'} →
                </Link>
              </div>
            ))}
          </div>
        ) : (
          <p className="px-5 py-10 text-center text-sm text-slate-500">
            No accounts yet. Add your cash box, bKash/Nagad and bank accounts to start recording.
          </p>
        )}
      </section>

      <section className="admin-card overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-ink-700 px-5 py-4">
          <h2 className="font-bold text-fg">Recent entries</h2>
          <Link
            href="/admin/accounts/transactions"
            className="text-sm text-slate-400 hover:text-blue-300"
          >
            All transactions →
          </Link>
        </div>
        <TransactionsTable
          items={o.recent}
          onDelete={
            manage ? (id) => deleteTransaction.bind(null, id, '/admin/accounts') : undefined
          }
        />
      </section>
    </>
  );
}
