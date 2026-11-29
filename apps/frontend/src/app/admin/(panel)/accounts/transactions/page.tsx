import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type MoneyAccount,
  TRANSACTION_TYPES,
  type TransactionsPage,
  canManage,
} from '@ehans/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { AdminIcon } from '@/components/admin/icon';
import { Pagination } from '@/components/admin/pagination';
import { TransactionsTable } from '@/components/admin/transactions-table';
import { PageHeader } from '@/components/admin/ui';
import { money } from '@/lib/admin/format';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { deleteTransaction } from '../actions';

export const metadata: Metadata = { title: 'Transactions' };

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Accounts → Transactions: every entry, filtered by type, account, category and dates. */
export default async function TransactionsListPage({
  searchParams,
}: PageProps<'/admin/accounts/transactions'>) {
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : '');
  const filters: Record<string, string> = {};
  if (TRANSACTION_TYPES.includes(str('type') as never)) filters.type = str('type');
  if (/^[0-9a-f-]{36}$/i.test(str('accountId'))) filters.accountId = str('accountId');
  if (/^[a-z_]{1,30}$/.test(str('category'))) filters.category = str('category');
  if (DAY.test(str('from'))) filters.from = str('from');
  if (DAY.test(str('to'))) filters.to = str('to');
  const page = Math.max(1, Number(str('page')) || 1);
  const query = new URLSearchParams({ ...filters, page: String(page) });

  const [user, accounts, list] = await Promise.all([
    getCurrentAdmin(),
    adminApi<MoneyAccount[]>('/accounts/money'),
    adminApi<TransactionsPage>(`/accounts/transactions?${query.toString()}`),
  ]);
  const manage = canManage(user, 'accounts');
  const returnTo = `/admin/accounts/transactions?${query.toString()}`;

  return (
    <>
      {manage ? null : <ReadOnlyNotice />}
      <PageHeader
        title="Transactions"
        description="Income, expenses and transfers between accounts."
      >
        {manage ? (
          <Link href="/admin/accounts/new" className="admin-btn-primary">
            <AdminIcon name="plus" className="size-4" /> Record money
          </Link>
        ) : null}
      </PageHeader>

      <form
        action="/admin/accounts/transactions"
        className="admin-card mb-4 grid gap-3 p-4 sm:grid-cols-3 xl:grid-cols-6"
      >
        <select
          name="type"
          defaultValue={filters.type ?? ''}
          className="admin-input"
          aria-label="Type"
        >
          <option value="">All types</option>
          <option value="income">Income</option>
          <option value="expense">Expense</option>
          <option value="transfer">Transfer</option>
        </select>
        <select
          name="accountId"
          defaultValue={filters.accountId ?? ''}
          className="admin-input"
          aria-label="Account"
        >
          <option value="">All accounts</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <select
          name="category"
          defaultValue={filters.category ?? ''}
          className="admin-input"
          aria-label="Category"
        >
          <option value="">All categories</option>
          <optgroup label="Expenses">
            {Object.entries(EXPENSE_CATEGORIES).map(([k, c]) => (
              <option key={`e-${k}`} value={k}>
                {c.label}
              </option>
            ))}
          </optgroup>
          <optgroup label="Income">
            {Object.entries(INCOME_CATEGORIES)
              .filter(([k]) => !(k in EXPENSE_CATEGORIES))
              .map(([k, c]) => (
                <option key={`i-${k}`} value={k}>
                  {c.label}
                </option>
              ))}
          </optgroup>
        </select>
        <input
          type="date"
          name="from"
          defaultValue={filters.from}
          className="admin-input"
          aria-label="From"
        />
        <input
          type="date"
          name="to"
          defaultValue={filters.to}
          className="admin-input"
          aria-label="To"
        />
        <div className="flex gap-2">
          <button type="submit" className="admin-btn-primary flex-1">
            Filter
          </button>
          <Link href="/admin/accounts/transactions" className="admin-btn-secondary">
            Clear
          </Link>
        </div>
      </form>

      <div className="mb-4 flex flex-wrap gap-6 text-sm">
        <span className="text-slate-400">
          {list.total} {list.total === 1 ? 'entry' : 'entries'}
        </span>
        <span className="text-slate-400">
          In: <strong className="text-emerald-400">{money(list.totals.income)}</strong>
        </span>
        <span className="text-slate-400">
          Out: <strong className="text-rose-400">{money(list.totals.expense)}</strong>
        </span>
      </div>

      <div className="admin-card overflow-hidden">
        <TransactionsTable
          items={list.items}
          empty={Object.keys(filters).length ? 'No entries match.' : 'Nothing recorded yet.'}
          onDelete={manage ? (id) => deleteTransaction.bind(null, id, returnTo) : undefined}
        />
      </div>
      <Pagination
        page={list.page}
        pageSize={list.pageSize}
        total={list.total}
        totalPages={list.totalPages}
        basePath="/admin/accounts/transactions"
        query={filters}
      />
    </>
  );
}
