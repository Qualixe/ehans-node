import {
  type AccountsMonth,
  type PayrollMonth,
  type TransactionsPage,
  canManage,
  categoryLabel,
} from '@ehans/shared';
import Link from 'next/link';
import { Icon } from '@/components/admin/demo-icon';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import {
  AccIcon,
  AccLogo,
  MONTH_RE,
  MonthNav,
  money,
  plural,
} from '@/components/admin/finance/ac-bits';
import {
  CategoriesButton,
  LoansCard,
  LockBar,
  LockButton,
} from '@/components/admin/finance/ac-extras';
import { EntriesTable } from '@/components/admin/finance/entries-table';
import { EntryButton } from '@/components/admin/finance/entry-modal';
import { FinTabs } from '@/components/admin/finance/fin-tabs';
import { type CategoryChip, MonthEntries } from '@/components/admin/finance/month-entries';
import { BudgetButton } from '@/components/admin/finance/overview-plan';
import { BillsButton } from '@/components/admin/finance/salary-screen';
import { tk } from '@/components/admin/panel/fmt';
import { dhakaToday } from '@/lib/admin/format';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

/** "Hand cash, bank, bKash & Nagad together" (demo am-nl). */
const together = (names: string[]) => {
  const n = names.map((x, i) => (i && /^(bank|hand cash|cash)$/i.test(x) ? x.toLowerCase() : x));
  if (!n.length) return 'Your accounts together';
  return `${n.length > 1 ? `${n.slice(0, -1).join(', ')} & ${n[n.length - 1]}` : n[0]} together`;
};

type Search = Record<string, string | string[] | undefined>;

/**
 * Accounts → Income (`/admin/accounts/income`) and Expenses (`/admin/accounts/expenses`), the
 * client's Accounts demo acTxPage: the month's total by account, category chips, the entries.
 * `/admin/accounts/transactions` keeps the plain list of every entry.
 */
export async function LedgerView({ type, sp }: { type?: 'income' | 'expense'; sp: Search }) {
  if (!type) return <AllEntries sp={sp} />;
  const asked = typeof sp.month === 'string' && MONTH_RE.test(sp.month) ? sp.month : null;
  const [user, data] = await Promise.all([
    getCurrentAdmin(),
    adminApi<AccountsMonth>(`/accounts/month${asked ? `?month=${asked}` : ''}`),
  ]);
  const payroll =
    type === 'expense'
      ? await adminApi<PayrollMonth>(`/accounts/payroll?month=${data.month.key}`)
      : null;
  const manage = canManage(user, 'accounts');
  const today = dhakaToday();
  const thisMonth = today.slice(0, 7);
  const m = data.month;
  const income = type === 'income';
  const mn = m.label.split(' ')[0]!;
  const pmn = data.previous.label.split(' ')[0]!;
  const base = income ? '/admin/accounts/income' : '/admin/accounts/expenses';

  const list = data.entries.filter((t) => t.type === type).reverse();
  const total = list.reduce((n, t) => n + t.amount, 0);
  const prevTotal = income ? data.previous.income : data.previous.expense;
  const delta = prevTotal ? Math.round(((total - prevTotal) / prevTotal) * 100) : null;
  const sums = new Map<string, number>();
  for (const t of list)
    sums.set(t.category ?? 'other', (sums.get(t.category ?? 'other') ?? 0) + t.amount);
  const chips: CategoryChip[] = [...sums.entries()]
    .map(([key, amount]) => ({
      key,
      label: categoryLabel(type, key),
      amount,
      budget: income ? undefined : data.plan.budgets[key],
    }))
    .sort((a, b) => b.amount - a.amount);
  const byAccount = data.accounts
    .map((a) => ({
      a,
      v: list.filter((t) => t.account.id === a.id).reduce((n, t) => n + t.amount, 0),
    }))
    .filter((x) => x.v);
  const spent: Partial<Record<string, number>> = Object.fromEntries(sums);

  // income page: money in every account (demo acIncCards)
  const active = data.accounts.filter((a) => a.isActive);
  const startAll = data.accounts.reduce((n, a) => n + (data.opening[a.id] ?? 0), 0);
  const inAll = data.entries.filter((t) => t.type === 'income').reduce((n, t) => n + t.amount, 0);
  const outAll = data.entries.filter((t) => t.type === 'expense').reduce((n, t) => n + t.amount, 0);

  const summary = (
    <div className="card ac-sum">
      <span>{income ? 'Money in this month' : 'Total expenses'}</span>
      <b className="num" style={{ color: income ? 'var(--ok)' : 'var(--ink)' }}>
        {tk(total)}
      </b>
      <small>
        {income ? (
          <>
            All money you added in {mn} · not your balance
            <br />
          </>
        ) : null}
        {plural(list.length, 'entry', 'entries')}
        {delta === null ? null : (
          <>
            {' · '}
            <span style={{ color: delta >= 0 === income ? 'var(--ok)' : 'var(--bad)' }}>
              {delta >= 0 ? '▲' : '▼'} {Math.abs(delta)}%
            </span>{' '}
            vs {m.current ? `same days of ${pmn}` : pmn}
          </>
        )}
      </small>
      <div className="ac-acc">
        {byAccount.length ? (
          byAccount.map(({ a, v }) => (
            <div key={a.id}>
              <AccIcon a={a} />
              <span>{a.name}</span>
              <b className="num">{tk(v)}</b>
            </div>
          ))
        ) : (
          <span className="small muted">—</span>
        )}
      </div>
    </div>
  );

  return (
    <>
      <FinTabs on={type} />
      {manage ? null : <ReadOnlyNotice />}
      <div className="ac-page">
        <div className="ac-top">
          <MonthNav
            month={m.key}
            max={thisMonth}
            current={thisMonth}
            href={(k) => (k === thisMonth ? base : `${base}?month=${k}`)}
          />
          {manage ? (
            <div className="row" style={{ gap: 8 }}>
              <LockButton month={m.key} current={thisMonth} plan={data.plan} />
              {!income && payroll ? (
                <>
                  <BillsButton
                    data={payroll}
                    accounts={data.accounts}
                    today={today}
                    plan={data.plan}
                    className="btn"
                    startOpen={sp.bills === '1'}
                  >
                    <Icon name="note" />
                    Monthly bills
                  </BillsButton>
                  <BudgetButton plan={data.plan} spent={spent} monthName={mn} className="btn">
                    <Icon name="pulse" />
                    Budgets
                  </BudgetButton>
                  <CategoriesButton plan={data.plan} use={data.categoryUse} className="btn">
                    <Icon name="gear" />
                    Categories
                  </CategoriesButton>
                </>
              ) : null}
              <EntryButton
                kind={type}
                accounts={data.accounts}
                today={today}
                plan={data.plan}
                className="btn primary"
              >
                <Icon name="plus" />
                {income ? 'Add money' : 'Add expense'}
              </EntryButton>
            </div>
          ) : null}
        </div>

        <LockBar month={m.key} current={thisMonth} plan={data.plan} />
        {income ? (
          <div className="am-cards">
            <div className="card am-c am-now">
              <div className="am-cb">
                <small>{m.current ? 'All money now' : `All money at end of ${mn}`}</small>
                <b className="num">{money(startAll + inAll - outAll)}</b>
                <span className="am-nl">{together(active.map((a) => a.name))}</span>
              </div>
              <div className="am-nf">
                <div>
                  <span>Start of {mn}</span>
                  <b className="num">{money(startAll)}</b>
                </div>
                <div>
                  <span>+ Money in</span>
                  <b className="num">{tk(inAll)}</b>
                </div>
                <div>
                  <span>− Money out</span>
                  <b className="num">{tk(outAll)}</b>
                </div>
              </div>
            </div>
            {active.map((a) => (
              <div className="card am-c" key={a.id}>
                <AccLogo a={a} />
                <div className="am-cb">
                  <small>{a.name}</small>
                  <b className="num">{money(a.balance)}</b>
                </div>
                {manage ? (
                  <EntryButton
                    kind="income"
                    account={a.id}
                    accounts={data.accounts}
                    today={today}
                    className="btn sm am-add"
                  >
                    <Icon name="plus" />
                    Add money
                  </EntryButton>
                ) : null}
              </div>
            ))}
          </div>
        ) : null}

        <MonthEntries
          summary={summary}
          chips={chips}
          total={total}
          entries={list}
          expense={!income}
          manage={manage}
          edit={{ accounts: data.accounts, today, plan: data.plan, loans: data.loans }}
        />
        {income ? (
          <LoansCard loans={data.loans} accounts={data.accounts} today={today} manage={manage} />
        ) : null}
      </div>
    </>
  );
}

/** `/admin/accounts/transactions`: every entry, newest first, 25 per page. */
async function AllEntries({ sp }: { sp: Search }) {
  const page = Math.max(1, Number(typeof sp.page === 'string' ? sp.page : 1) || 1);
  const [user, list] = await Promise.all([
    getCurrentAdmin(),
    adminApi<TransactionsPage>(`/accounts/transactions?page=${page}`),
  ]);
  const manage = canManage(user, 'accounts');
  const link = (p: number) => `/admin/accounts/transactions${p > 1 ? `?page=${p}` : ''}`;
  return (
    <>
      <FinTabs on={null} />
      {manage ? null : <ReadOnlyNotice />}
      <div className="ac-page">
        <div className="ac-top">
          <div>
            <h2 className="dash-h">All entries</h2>
            <div className="small muted">
              {plural(list.total, 'entry', 'entries')} · in {tk(list.totals.income)} · out{' '}
              {tk(list.totals.expense)}
            </div>
          </div>
        </div>
        <div className="card dc" style={{ padding: 0 }}>
          <EntriesTable entries={list.items} manage={manage} />
        </div>
        {list.totalPages > 1 ? (
          <div className="row" style={{ justifyContent: 'center', gap: 8 }}>
            {page > 1 ? (
              <Link className="btn sm" href={link(page - 1)}>
                ‹ Newer
              </Link>
            ) : null}
            <span className="small muted">
              Page {page} of {list.totalPages}
            </span>
            {page < list.totalPages ? (
              <Link className="btn sm" href={link(page + 1)}>
                Older ›
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>
    </>
  );
}
