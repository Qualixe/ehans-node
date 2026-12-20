import {
  type AccountTransaction,
  type AccountsOverview,
  canManage,
  EXPENSE_CATEGORIES,
  type MoneyAccount,
  categoryLabel,
  isCustomCategory,
  type PayrollMonth,
  type TransactionsPage,
} from '@ehans/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { YearReportButton } from '@/components/admin/finance/ac-extras';
import { getStoreSettings } from '@/lib/store-settings';
import { Icon } from '@/components/admin/demo-icon';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { EntryButton } from '@/components/admin/finance/entry-modal';
import { FinTabs } from '@/components/admin/finance/fin-tabs';
import { EXPENSE_META } from '@/components/admin/finance/expense-meta';
import { BudgetButton, OwnerButton } from '@/components/admin/finance/overview-plan';
import { tk } from '@/components/admin/panel/fmt';
import { dhakaToday } from '@/lib/admin/format';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Accounts' };

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const money = (n: number) => (n < 0 ? `−${tk(-n)}` : tk(n));
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const dayShort = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const shift = (m: string, by: number) => {
  const d = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

/** The demo's account colours: cash green, bank blue, bKash pink, Nagad orange. */
function accountColour(a: MoneyAccount) {
  if (a.kind === 'cash') return '#0F8A57';
  if (a.kind === 'bank') return '#1C6FD1';
  if (/nagad/i.test(a.name)) return '#F26A21';
  if (/bkash|bikash/i.test(a.name)) return '#E2136E';
  return '#5E6470';
}

/** Which "This month" line an expense category belongs to (demo acOverview .pl). */
const outGroup = (category: string) =>
  category === 'stock'
    ? 'buy'
    : category === 'salary'
      ? 'salary'
      : category === 'withdrawal'
        ? 'draw'
        : category === 'loan_repay'
          ? 'repay'
          : 'expense';

function Delta({ now, before, good }: { now: number; before: number; good: boolean }) {
  if (!before) return null;
  const p = Math.round(((now - before) / before) * 100);
  return (
    <small className="ov-d" style={{ color: p >= 0 === good ? 'var(--ok)' : 'var(--bad)' }}>
      {p >= 0 ? '▲' : '▼'} {Math.abs(p)}%
    </small>
  );
}

function Bars({
  rows,
  total,
  colour,
  empty,
}: {
  rows: [string, number][];
  total: number;
  colour: string;
  empty: string;
}) {
  if (!rows.length) return <div className="empty">{empty}</div>;
  const max = rows[0]![1] || 1;
  const rest = rows.slice(6).reduce((n, r) => n + r[1], 0);
  return (
    <div className="ov-bars">
      {rows.slice(0, 6).map(([label, v], i) => (
        <div className="ov-b" key={label}>
          <div>
            <span>
              <em>{i + 1}</em>
              {label}
            </span>
            <b className="num">{tk(v)}</b>
          </div>
          <i>
            <u style={{ width: `${Math.max(2, (v / max) * 100)}%`, background: colour }}></u>
          </i>
          <small>{total ? Math.round((v / total) * 100) : 0}% of total</small>
        </div>
      ))}
      {rows.length > 6 ? (
        <small className="muted">
          + {rows.length - 6} more · {tk(rest)}
        </small>
      ) : null}
    </div>
  );
}

const entryText = (t: AccountTransaction) =>
  t.type === 'transfer'
    ? `Transfer ${t.account.name} → ${t.toAccount?.name ?? ''}`
    : t.categoryLabel;

/** Accounts → Overview (client's Accounts demo acOverview), on real entries only. */
export default async function AccountsOverviewPage({ searchParams }: PageProps<'/admin/accounts'>) {
  const sp = await searchParams;
  const asked = typeof sp.month === 'string' && MONTH_RE.test(sp.month) ? sp.month : null;
  const user = await getCurrentAdmin();
  const o = await adminApi<AccountsOverview>(`/accounts/overview${asked ? `?month=${asked}` : ''}`);
  const store = await getStoreSettings();
  const m = o.month;
  const from = `${m.key}-01`;
  const to = `${m.key}-${String(m.day).padStart(2, '0')}`;
  const [payroll, salaryMonth, draws] = await Promise.all([
    adminApi<PayrollMonth>(`/accounts/payroll?month=${m.key}`),
    adminApi<PayrollMonth>(`/accounts/payroll?month=${o.previous.key}`),
    adminApi<TransactionsPage>(
      `/accounts/transactions?type=expense&category=withdrawal&from=${from}&to=${to}`,
    ),
  ]);
  const manage = canManage(user, 'accounts');
  const today = dhakaToday();
  const mn = m.label.split(' ')[0]!;
  const pmn = o.previous.label.split(' ')[0]!;
  const mon3 = mn.slice(0, 3);

  // hero
  const accounts = o.accounts.filter((a) => a.isActive);
  const net = m.income - m.expense;

  // this month
  const outBy = (g: string) =>
    m.byCategory
      .filter((c) => c.type === 'expense' && outGroup(c.category) === g)
      .reduce((n, c) => n + c.amount, 0);
  const countBy = (g: string) =>
    m.byCategory
      .filter((c) => c.type === 'expense' && outGroup(c.category) === g)
      .reduce((n, c) => n + c.count, 0);
  const exM = outBy('expense');
  const buyM = outBy('buy');
  const salM = outBy('salary');
  const wdM = outBy('draw');
  const rpM = outBy('repay');

  // budgets
  const spent: Partial<Record<string, number>> = {};
  for (const c of m.byCategory) if (c.type === 'expense') spent[c.category] = c.amount;
  const budgets = (Object.entries(o.plan.budgets) as [string, number][])
    .filter(([c, v]) => v > 0 && (c in EXPENSE_CATEGORIES || isCustomCategory(c)))
    .map(([c, bud]) => ({ c, bud, sp: spent[c] ?? 0 }))
    .sort((x, y) => y.sp / y.bud - x.sp / x.bud);
  const tb = budgets.reduce((n, x) => n + x.bud, 0);
  const ts = budgets.reduce((n, x) => n + x.sp, 0);
  const overCount = budgets.filter((x) => x.sp > x.bud).length;

  // owner salary
  const ownerSal = o.plan.ownerSalary;
  const ownerLeft = ownerSal - wdM;
  const ownerOver = ownerSal > 0 && wdM > ownerSal;
  const ownerPct = ownerSal ? wdM / ownerSal : 0;

  // monthly bills: last month's staff salary (paid on the salary day), then each bill
  const sd = o.plan.salaryDay;
  const staff = salaryMonth.employees.filter((e) => e.isActive || e.paid + e.advances);
  const salTotal = staff.reduce((n, e) => n + e.salary, 0);
  const salLeft = staff.reduce((n, e) => n + e.left, 0);
  const bills = payroll.bills
    .filter((b) => b.isActive || b.paid)
    .sort((x, y) => Number(!!x.paid) - Number(!!y.paid) || x.dueDay - y.dueDay);
  const dueNote = (day: number) =>
    !m.current ? null : day < m.day ? (
      <em className="late">{m.day - day} days late</em>
    ) : day - m.day <= 3 ? (
      <em className="soon">{day === m.day ? 'Due today' : `Due in ${day - m.day} days`}</em>
    ) : null;

  // where the money went / came from
  const outs = new Map<string, number>();
  for (const c of m.byCategory)
    if (c.type === 'expense') {
      const label = c.category === 'stock' ? 'Product purchase' : c.label;
      outs.set(label, (outs.get(label) ?? 0) + c.amount);
    }
  const outRows = [...outs.entries()].sort((a, b) => b[1] - a[1]);
  const inRows = m.byCategory
    .filter((c) => c.type === 'income')
    .map((c) => [c.label, c.amount] as [string, number]);

  return (
    <>
      <FinTabs on="overview" />
      {manage ? null : <ReadOnlyNotice />}
      <div className="ac-page">
        <div className="ac-top">
          <div className="row" style={{ gap: 8 }}>
            <Link
              className="ibtn"
              href={`/admin/accounts?month=${shift(m.key, -1)}`}
              aria-label="Previous month"
            >
              ‹
            </Link>
            <b className="ac-mon">{m.label}</b>
            {m.current ? (
              <button type="button" className="ibtn" aria-label="Next month" disabled>
                ›
              </button>
            ) : (
              <Link
                className="ibtn"
                href={`/admin/accounts?month=${shift(m.key, 1)}`}
                aria-label="Next month"
              >
                ›
              </Link>
            )}
            {m.current ? null : (
              <Link className="btn sm" href="/admin/accounts">
                Back to this month
              </Link>
            )}
          </div>
          {manage ? (
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <EntryButton kind="income" accounts={o.accounts} today={today} className="btn">
                <Icon name="plus" />
                Add money
              </EntryButton>
              <EntryButton
                kind="expense"
                accounts={o.accounts}
                today={today}
                plan={o.plan}
                className="btn"
              >
                <Icon name="plus" />
                Expense
              </EntryButton>
              <EntryButton kind="transfer" accounts={o.accounts} today={today} className="btn">
                <Icon name="undo" />
                Transfer
              </EntryButton>
              <YearReportButton storeName={store.name} className="btn">
                <Icon name="print" />
                Year report
              </YearReportButton>
              <Link className="btn" href="/admin/accounts/profit-loss">
                <Icon name="pulse" />
                Profit &amp; loss
              </Link>
              <Link className="btn primary" href="/admin/accounts/suppliers?buy=1">
                <Icon name="box" />
                Product purchase
              </Link>
            </div>
          ) : null}
        </div>

        <div className="ac-hero">
          <div className="card hm">
            <div className="hm-top">
              <div>
                <span className="hm-l">
                  {m.current ? 'Total money now' : `Total money on ${m.daysInMonth} ${mn}`}
                </span>
                <b className="hm-v num">{money(o.total)}</b>
                <span className="hm-s">
                  {net >= 0 ? '▲' : '▼'} {tk(Math.abs(net))} {net >= 0 ? 'more' : 'less'} than on 1{' '}
                  {mn}
                </span>
              </div>
              <Link className="hm-btn" href="/admin/accounts/cash-book">
                <Icon name="hist" />
                Cash book
              </Link>
            </div>
            <div className="hm-bar" role="img" aria-label="Where the money is kept">
              {accounts
                .filter((a) => a.balance > 0)
                .map((a) => (
                  <i
                    key={a.id}
                    style={{ flex: a.balance, background: accountColour(a) }}
                    title={`${a.name} ${tk(a.balance)}`}
                  ></i>
                ))}
            </div>
            <div className="hm-accs">
              {accounts.map((a) => (
                <Link key={a.id} href={`/admin/accounts/cash-book?account=${a.id}`}>
                  <span>
                    <i style={{ background: accountColour(a) }}></i>
                    {a.name}
                  </span>
                  <b className="num">{money(a.balance)}</b>
                  <small>
                    {o.total > 0 ? Math.round((Math.max(0, a.balance) / o.total) * 100) : 0}%
                  </small>
                </Link>
              ))}
            </div>
          </div>

          <div className="card pl">
            <div className="dc-h">
              <h3>{m.current ? 'This month' : m.label}</h3>
              <span className="small muted">
                vs {m.current ? 'same days of ' : ''}
                {pmn}
              </span>
            </div>
            <div className="pl-list">
              <div className="pl-r">
                <span>
                  Money in<small>{plural(m.entries.income, 'entry', 'entries')}</small>
                </span>
                <b className="num" style={{ color: 'var(--ok)' }}>
                  {tk(m.income)} <Delta now={m.income} before={o.previous.income} good />
                </b>
              </div>
              <div className="pl-r">
                <span>
                  Expenses<small>{plural(countBy('expense'), 'entry', 'entries')}</small>
                </span>
                <b className="num">−{tk(exM)}</b>
              </div>
              <div className="pl-r">
                <span>
                  Product purchase<small>{plural(countBy('buy'), 'purchase', 'purchases')}</small>
                </span>
                <b className="num">−{tk(buyM)}</b>
              </div>
              <div className="pl-r">
                <span>Salary &amp; advance</span>
                <b className="num">−{tk(salM)}</b>
              </div>
              {wdM ? (
                <div className="pl-r">
                  <span>
                    Owner withdrawal<small>Taken for personal use</small>
                  </span>
                  <b className="num">−{tk(wdM)}</b>
                </div>
              ) : null}
              {rpM ? (
                <div className="pl-r">
                  <span>
                    Loan repaid<small>Money paid back</small>
                  </span>
                  <b className="num">−{tk(rpM)}</b>
                </div>
              ) : null}
              <div className="pl-r sub">
                <span>Total money out</span>
                <b className="num">
                  −{tk(m.expense)}{' '}
                  <Delta now={m.expense} before={o.previous.expense} good={false} />
                </b>
              </div>
            </div>
            <div className={`pl-net ${net < 0 ? 'neg' : ''}`}>
              <span>
                {net >= 0
                  ? m.current
                    ? 'Saved this month'
                    : `Saved in ${mn}`
                  : 'Spent more than came in'}
                <small>Money in − money out</small>
              </span>
              <b className="num">{money(net)}</b>
            </div>
          </div>
        </div>

        <div className="dgrid2">
          <div className="card dc">
            <div className="dc-h">
              <h3>Monthly budgets</h3>
              {manage ? (
                <BudgetButton plan={o.plan} spent={spent} monthName={mn} className="btn sm">
                  <Icon name="edit" />
                  Set budgets
                </BudgetButton>
              ) : null}
            </div>
            {budgets.length ? (
              <div className="bd-grid2">
                {budgets.map((x) => {
                  const p = x.sp / x.bud;
                  const left = x.bud - x.sp;
                  const st = p > 1 ? 'over' : p >= 0.8 ? 'near' : '';
                  return (
                    <div className={`bdc ${st}`} key={x.c}>
                      <div className="bdc-h">
                        <b>{categoryLabel('expense', x.c)}</b>
                        {st === 'over' ? (
                          <em className="bdc-tag">
                            <Icon name="alert" />
                            Over
                          </em>
                        ) : st === 'near' ? (
                          <em className="bdc-tag nr">Almost</em>
                        ) : (
                          <i>
                            <Icon
                              name={(EXPENSE_META[x.c as keyof typeof EXPENSE_META] ?? ['tag'])[0]}
                            />
                          </i>
                        )}
                      </div>
                      <small>{left < 0 ? 'Over budget by' : 'Left to spend'}</small>
                      <strong className="num">{tk(Math.abs(left))}</strong>
                      <span className="bdc-bar">
                        <u style={{ width: `${Math.min(100, p * 100)}%` }}></u>
                      </span>
                      <small className="num">
                        {tk(x.sp)} spent of {tk(x.bud)}
                      </small>
                    </div>
                  );
                })}
                <div className="bdc bdc-all">
                  <small>All budgets</small>
                  <strong className="num" style={{ color: tb - ts < 0 ? 'var(--bad)' : 'inherit' }}>
                    {tk(Math.abs(tb - ts))}
                  </strong>
                  <small>
                    {tb - ts < 0 ? 'over' : 'left'} of {tk(tb)}
                    {overCount ? (
                      <>
                        {' · '}
                        <b style={{ color: 'var(--bad)' }}>{overCount} over</b>
                      </>
                    ) : null}
                  </small>
                </div>
              </div>
            ) : (
              <div className="bg-empty">
                <b>No budgets yet</b>
                <span>
                  Set a monthly limit for categories like Accessories, Employee snacks or Office
                  setup. You&apos;ll see here how much is used.
                </span>
                {manage ? (
                  <BudgetButton
                    plan={o.plan}
                    spent={spent}
                    monthName={mn}
                    className="btn sm primary"
                  >
                    <Icon name="plus" />
                    Set budgets
                  </BudgetButton>
                ) : null}
              </div>
            )}
          </div>

          <div className="ov-col">
            <div className={`card dc ow ${ownerOver ? 'over' : ''}`}>
              <div className="dc-h">
                <h3>Your salary</h3>
                {manage ? (
                  <div className="row" style={{ gap: 6 }}>
                    <OwnerButton plan={o.plan} className="ibtn sm" label="Set your monthly salary">
                      <Icon name="edit" />
                    </OwnerButton>
                    {m.current ? (
                      <EntryButton
                        kind="expense"
                        category="withdrawal"
                        title="Owner withdrawal"
                        plan={o.plan}
                        accounts={o.accounts}
                        today={today}
                        className="btn sm dark-b"
                      >
                        <Icon name="wallet" />
                        Withdraw
                      </EntryButton>
                    ) : null}
                  </div>
                ) : null}
              </div>
              {ownerSal ? (
                <>
                  <div className="ow-top">
                    <div>
                      <small>{ownerOver ? 'Over your salary by' : 'Left to withdraw'}</small>
                      <strong className="num">{tk(Math.abs(ownerLeft))}</strong>
                    </div>
                    {ownerOver ? (
                      <em className="bdc-tag">
                        <Icon name="alert" />
                        Over
                      </em>
                    ) : null}
                  </div>
                  <span className="bdc-bar">
                    <u style={{ width: `${Math.min(100, ownerPct * 100)}%` }}></u>
                  </span>
                  <div className="ow-f">
                    <small className="num">
                      {tk(wdM)} taken of {tk(ownerSal)}
                    </small>
                    <small>{Math.round(ownerPct * 100)}%</small>
                  </div>
                  {draws.items.length ? (
                    <div className="ow-list">
                      {draws.items.slice(0, 4).map((t) => (
                        <Link key={t.id} href={`/admin/accounts/cash-book?account=${t.account.id}`}>
                          <span>
                            {dayShort(t.date)}
                            <small>
                              {t.account.name}
                              {t.note ? ` · ${t.note}` : ''}
                            </small>
                          </span>
                          <b className="num">{tk(t.amount)}</b>
                        </Link>
                      ))}
                      {draws.items.length > 4 ? (
                        <small className="muted">+ {draws.items.length - 4} more</small>
                      ) : null}
                    </div>
                  ) : (
                    <div className="small muted" style={{ paddingTop: 8 }}>
                      Nothing taken in {mn} yet.
                    </div>
                  )}
                </>
              ) : (
                <div className="bg-empty">
                  <span>
                    Set your monthly salary as the owner. Every owner withdrawal is taken from it,
                    so you always see how much is left.
                  </span>
                  {manage ? (
                    <OwnerButton plan={o.plan} className="btn sm primary">
                      <Icon name="plus" />
                      Set your salary
                    </OwnerButton>
                  ) : null}
                </div>
              )}
            </div>

            <div className="card dc">
              <div className="dc-h">
                <h3>Monthly bills</h3>
                <Link
                  className="linkbtn"
                  href={`/admin/accounts/expenses?${m.current ? '' : `month=${m.key}&`}bills=1`}
                >
                  Manage
                </Link>
              </div>
              <div className="bl-list">
                {salTotal ? (
                  <div className={`bl-r ${salLeft <= 0 ? 'paid' : ''}`}>
                    <span className="bl-d">
                      <b>{sd}</b>
                      <small>{mon3}</small>
                    </span>
                    <span className="bl-t">
                      <b>Staff salary · {pmn}</b>
                      <small>
                        {salLeft <= 0
                          ? `All ${staff.length} paid`
                          : (dueNote(sd) ??
                            `${plural(staff.filter((e) => e.left > 0).length, 'person', 'people')} left`)}
                      </small>
                    </span>
                    <b className="num">{tk(salLeft <= 0 ? salTotal : salLeft)}</b>
                    {salLeft <= 0 ? (
                      <span className="bl-ok">
                        <Icon name="check" />
                      </span>
                    ) : (
                      <Link
                        className="btn sm"
                        href={`/admin/accounts/salary?month=${o.previous.key}`}
                      >
                        Pay
                      </Link>
                    )}
                  </div>
                ) : null}
                {bills.map((b) => {
                  const last = b.payments[b.payments.length - 1];
                  return (
                    <div className={`bl-r ${b.paid ? 'paid' : ''}`} key={b.id}>
                      <span className="bl-d">
                        <b>{b.dueDay}</b>
                        <small>{mon3}</small>
                      </span>
                      <span className="bl-t">
                        <b>{b.name}</b>
                        <small>
                          {last
                            ? `Paid ${dayShort(last.date)} · ${last.account}`
                            : (dueNote(b.dueDay) ?? `Usually ${tk(b.amount)}`)}
                        </small>
                      </span>
                      <b className="num">{tk(b.paid || b.amount)}</b>
                      {b.paid ? (
                        <span className="bl-ok">
                          <Icon name="check" />
                        </span>
                      ) : (
                        <Link
                          className="btn sm"
                          href={`/admin/accounts/expenses?${m.current ? '' : `month=${m.key}&`}bills=1`}
                        >
                          Pay
                        </Link>
                      )}
                    </div>
                  );
                })}
                {!salTotal && !bills.length ? (
                  <div className="empty">No monthly bills yet</div>
                ) : null}
              </div>
            </div>
          </div>
        </div>

        <div className="ac-3">
          <div className="card dc">
            <div className="dc-h">
              <h3>Where the money went</h3>
              <Link className="linkbtn" href="/admin/accounts/expenses">
                Expenses
              </Link>
            </div>
            <Bars
              rows={outRows}
              total={m.expense}
              colour="var(--ink)"
              empty="No money out this month"
            />
          </div>
          <div className="card dc">
            <div className="dc-h">
              <h3>Where the money came from</h3>
              <Link className="linkbtn" href="/admin/accounts/income">
                Income
              </Link>
            </div>
            <Bars
              rows={inRows}
              total={m.income}
              colour="var(--ok)"
              empty="No money in this month"
            />
          </div>
          <div className="card dc">
            <div className="dc-h">
              <h3>Latest entries</h3>
              <Link className="linkbtn" href="/admin/accounts/cash-book">
                Cash book
              </Link>
            </div>
            {o.recent.length ? (
              <div className="fo-list">
                {o.recent.slice(0, 6).map((t) => (
                  <div className="fo-row" key={t.id}>
                    <span>
                      <b className="small">{entryText(t)}</b>
                      <small>
                        {dayShort(t.date)} · {t.type === 'transfer' ? 'Transfer' : t.account.name}
                        {t.note ? ` · ${t.note}` : ''}
                      </small>
                    </span>
                    <b
                      className="num small"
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
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty">Nothing here yet.</div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
