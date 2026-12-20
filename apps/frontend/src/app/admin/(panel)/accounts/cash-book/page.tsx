import {
  type AccountTransaction,
  type AccountsMonth,
  type TransactionsPage,
  canManage,
} from '@ehans/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon } from '@/components/admin/demo-icon';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import {
  AccLogo,
  MONTH_RE,
  MonthNav,
  Spark,
  accountColour,
  dayLong,
  money,
} from '@/components/admin/finance/ac-bits';
import {
  type BookDay,
  CashBookTable,
  CountCashButton,
  CsvButton,
  OpeningButton,
  PrintBookButton,
} from '@/components/admin/finance/cash-book';
import { LockBar, LockButton } from '@/components/admin/finance/ac-extras';
import { EntriesTable } from '@/components/admin/finance/entries-table';
import { EntryButton } from '@/components/admin/finance/entry-modal';
import { FinTabs } from '@/components/admin/finance/fin-tabs';
import { tk } from '@/components/admin/panel/fmt';
import { dhakaToday } from '@/lib/admin/format';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Cash book' };

/**
 * Accounts → Cash book (client's Accounts demo acBook): every day of the month with opening,
 * money in, money out and closing, for all money or one account; search across all entries.
 */
export default async function CashBookPage({
  searchParams,
}: PageProps<'/admin/accounts/cash-book'>) {
  const sp = await searchParams;
  const asked = typeof sp.month === 'string' && MONTH_RE.test(sp.month) ? sp.month : null;
  const q = typeof sp.q === 'string' ? sp.q.trim().slice(0, 80) : '';
  const [user, data, found] = await Promise.all([
    getCurrentAdmin(),
    adminApi<AccountsMonth>(`/accounts/month${asked ? `?month=${asked}` : ''}`),
    q
      ? adminApi<TransactionsPage>(`/accounts/transactions?${new URLSearchParams({ q })}`)
      : Promise.resolve(null),
  ]);
  const manage = canManage(user, 'accounts');
  const today = dhakaToday();
  const m = data.month;
  const thisMonth = today.slice(0, 7);
  const acc = data.accounts.find((a) => a.id === sp.account) ?? null;
  const active = data.accounts.filter((a) => a.isActive);
  const cash = active.find((a) => a.kind === 'cash');
  const mn = m.label.split(' ')[0]!;
  const link = (month: string, account = acc?.id) => {
    const p = new URLSearchParams();
    if (month !== thisMonth) p.set('month', month);
    if (account) p.set('account', account);
    return `/admin/accounts/cash-book${p.size ? `?${p}` : ''}`;
  };

  // all money leaves transfers out (they don't change the total)
  const hit = (t: AccountTransaction) =>
    acc ? t.account.id === acc.id || t.toAccount?.id === acc.id : t.type !== 'transfer';
  const inOf = (t: AccountTransaction) =>
    t.type === 'transfer' ? t.toAccount?.id === acc?.id : t.type === 'income';
  const open = acc
    ? (data.opening[acc.id] ?? 0)
    : data.accounts.reduce((n, a) => n + (data.opening[a.id] ?? 0), 0);
  const days: BookDay[] = [];
  let balance = open;
  for (let d = 1; d <= m.day; d++) {
    const date = `${m.key}-${String(d).padStart(2, '0')}`;
    const start = balance;
    const entries = data.entries
      .filter((t) => t.date === date && hit(t))
      .map((t) => {
        const isIn = inOf(t);
        balance += isIn ? t.amount : -t.amount;
        return { t, in: isIn, balance };
      });
    const dayIn = entries.filter((e) => e.in).reduce((n, e) => n + e.t.amount, 0);
    const dayOut = entries.filter((e) => !e.in).reduce((n, e) => n + e.t.amount, 0);
    days.push({ date, open: start, in: dayIn, out: dayOut, close: balance, entries });
  }
  days.reverse();
  const totalIn = days.reduce((n, d) => n + d.in, 0);
  const totalOut = days.reduce((n, d) => n + d.out, 0);
  const scope = acc ? acc.name : 'All money';
  const slug = acc ? acc.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') : 'all-money';

  return (
    <>
      <FinTabs on="book" />
      {manage ? null : <ReadOnlyNotice />}
      <div className="ac-page">
        <div className="ac-top">
          <MonthNav month={m.key} max={thisMonth} current={thisMonth} href={(k) => link(k)} />
          <div className="row" style={{ gap: 8 }}>
            <form className="bk-sr" action="/admin/accounts/cash-book">
              {asked ? <input type="hidden" name="month" value={asked} /> : null}
              {acc ? <input type="hidden" name="account" value={acc.id} /> : null}
              <input
                className="inp"
                name="q"
                defaultValue={q}
                placeholder="e.g. DESCO, Rahim or 1500"
                aria-label="Search all entries"
              />
            </form>
            {manage ? <LockButton month={m.key} current={thisMonth} plan={data.plan} /> : null}
            <CsvButton filename={`cash-book-${m.key}-${slug}.csv`} days={days} />
            <PrintBookButton />
          </div>
        </div>

        <div className="ac-top">
          <div className="ac-chips">
            <Link className={acc ? '' : 'on'} href={link(m.key, '')}>
              All money
            </Link>
            {data.accounts
              .filter((a) => a.isActive || a.id === acc?.id)
              .map((a) => (
                <Link key={a.id} className={acc?.id === a.id ? 'on' : ''} href={link(m.key, a.id)}>
                  {a.name}
                </Link>
              ))}
          </div>
          {manage ? (
            <div className="row" style={{ gap: 8 }}>
              <EntryButton
                kind="transfer"
                accounts={data.accounts}
                today={today}
                className="btn sm"
              >
                <Icon name="undo" />
                Transfer
              </EntryButton>
              <OpeningButton accounts={data.accounts} />
              {acc?.kind === 'cash' || (!acc && cash) ? (
                <CountCashButton account={acc ?? cash!} today={today} />
              ) : null}
            </div>
          ) : null}
        </div>

        {q ? null : <LockBar month={m.key} current={thisMonth} plan={data.plan} />}
        {q ? (
          <div className="card dc" style={{ padding: 0 }}>
            <div className="dc-h" style={{ padding: '14px 20px 4px' }}>
              <h3>
                {found?.total ?? 0} {found?.total === 1 ? 'entry' : 'entries'} for “{q}”
              </h3>
              <div className="row" style={{ gap: 12 }}>
                <span className="small muted">
                  In {tk(found?.totals.income ?? 0)} · Out {tk(found?.totals.expense ?? 0)} · all
                  months
                  {found && found.total > found.items.length
                    ? ` · newest ${found.items.length} shown`
                    : ''}
                </span>
                <Link className="btn sm" href={link(m.key)}>
                  <Icon name="x" />
                  Clear search
                </Link>
              </div>
            </div>
            <EntriesTable
              entries={found?.items ?? []}
              manage={manage}
              edit={{ accounts: data.accounts, today, plan: data.plan, loans: data.loans }}
            />
          </div>
        ) : (
          <>
            {acc ? (
              <div className="card bk-acc">
                <AccLogo a={acc} />
                <div className="bk-acc-t">
                  <b>{acc.name}</b>
                  <small>
                    Opened with {tk(acc.openingBalance)}
                    {acc.isActive ? '' : ' · switched off'} ·{' '}
                    <Link href={`/admin/accounts/money/${acc.id}/edit`}>Edit account</Link>
                  </small>
                </div>
                <div className="bk-acc-sp" style={{ color: accountColour(acc) }}>
                  <Spark values={data.last30[acc.id] ?? []} />
                  <small>Last 30 days</small>
                </div>
                <div className="bk-acc-v">
                  <small>Balance now</small>
                  <b className="num">{money(acc.balance)}</b>
                </div>
              </div>
            ) : null}

            <div className="bk-sum card">
              <div>
                <small>Opening · 1 {mn}</small>
                <b className="num">{money(open)}</b>
              </div>
              <em>+</em>
              <div>
                <small>Money in</small>
                <b className="num" style={{ color: 'var(--ok)' }}>
                  {tk(totalIn)}
                </b>
              </div>
              <em>−</em>
              <div>
                <small>Money out</small>
                <b className="num">{tk(totalOut)}</b>
              </div>
              <em>=</em>
              <div className="fr">
                <small>{m.current ? 'Closing now' : 'Closing'}</small>
                <b className="num">{money(open + totalIn - totalOut)}</b>
              </div>
            </div>

            <CashBookTable
              days={days}
              monthLabel={m.label}
              scope={scope}
              open={open}
              totalIn={totalIn}
              totalOut={totalOut}
              today={today}
              manage={manage}
            />
            <p className="small muted" style={{ margin: 0 }}>
              Click a day to see its entries.{' '}
              {acc
                ? 'Transfers in and out of this account are included.'
                : "Transfers between your own accounts are left out because they don't change the total."}
              {m.current ? '' : ` Balances as on ${dayLong(`${m.key}-${m.daysInMonth}`)}.`}
            </p>
          </>
        )}
      </div>
    </>
  );
}
