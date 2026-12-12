import {
  type AccountsOverview,
  type CategoryAmount,
  canManage,
  canView,
  type PayrollMonth,
  type ShipmentsPage,
  type SuppliersPage,
} from '@ehans/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon } from '@/components/admin/demo-icon';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { FinTabs } from '@/components/admin/finance/fin-tabs';
import { tk } from '@/components/admin/panel/fmt';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Accounts' };

const KIND_ICON = { cash: 'cash', mobile: 'wa', bank: 'bank' } as const;
const KIND_LABEL = { cash: 'Cash box', mobile: 'Mobile wallet', bank: 'Bank account' } as const;
const KIND_COLOUR = { cash: '#0F8A57', mobile: '#E2136E', bank: '#1C6FD1' } as const;

function Row({
  label,
  note,
  value,
  href,
}: {
  label: string;
  note: string;
  value: number;
  href: string;
}) {
  return (
    <Link className="fo-li" href={href}>
      <span>
        <b>{label}</b>
        <small>{note}</small>
      </span>
      <b className="num">{tk(value)}</b>
    </Link>
  );
}

/** Accounts → Dashboard (client's final demo finOverview): money in hand, in and out, to receive, to pay. */
export default async function AccountsDashboard() {
  const user = await getCurrentAdmin();
  const [o, spending, suppliers, payroll, ship] = await Promise.all([
    adminApi<AccountsOverview>('/accounts/overview'),
    adminApi<CategoryAmount[]>('/accounts/spending'),
    adminApi<SuppliersPage>('/accounts/suppliers'),
    adminApi<PayrollMonth>('/accounts/payroll'),
    // Courier & COD lives in the orders section
    canView(user, 'orders') ? adminApi<ShipmentsPage>('/ops/shipments') : Promise.resolve(null),
  ]);
  const manage = canManage(user, 'accounts');
  const net = o.month.income - o.month.expense;
  const inTransit = ship ? ship.couriers.reduce((n, c) => n + c.inTransitCod, 0) : 0;
  const payout = ship ? ship.payouts.reduce((n, p) => n + p.net, 0) : 0;
  const payoutParcels = ship ? ship.payouts.reduce((n, p) => n + p.parcels, 0) : 0;
  const salaryLeft = payroll.employees.filter((e) => e.isActive).reduce((n, e) => n + e.left, 0);
  const unpaidBills = payroll.bills.filter((b) => b.isActive && !b.paid);
  const billLeft = unpaidBills.reduce((n, b) => n + b.amount, 0);
  const supplierDue = suppliers.suppliers.reduce((n, s) => n + s.due, 0);
  const owed = suppliers.suppliers.filter((s) => s.due > 0).length;
  const spent = spending.filter((c) => c.amount > 0);
  const cmax = Math.max(1, ...spent.map((c) => c.amount));

  return (
    <>
      <FinTabs on="overview" />
      {manage ? null : <ReadOnlyNotice />}
      <div className="rep">
        <div className="rep-head">
          <div>
            <h2 className="dash-h">{o.month.label}</h2>
            <div className="small muted">Money in and out this month</div>
          </div>
          {manage ? (
            <div className="row">
              <Link className="btn" href="/admin/accounts/profit-loss">
                <Icon name="pulse" />
                Profit & loss
              </Link>
              <Link className="btn" href="/admin/accounts/new?type=income">
                <Icon name="plus" />
                Income
              </Link>
              <Link className="btn" href="/admin/accounts/new?type=expense">
                <Icon name="plus" />
                Expense
              </Link>
              <Link className="btn primary" href="/admin/accounts/suppliers?buy=1">
                <Icon name="plus" />
                Product purchase
              </Link>
            </div>
          ) : null}
        </div>
        <div className="top3">
          <div className="card t3">
            <span>Money in hand</span>
            <b className="num">{tk(o.total)}</b>
            <small>All accounts that are switched on</small>
          </div>
          <div className="card t3">
            <span>Income this month</span>
            <b className="num" style={{ color: 'var(--ok)' }}>
              {tk(o.month.income)}
            </b>
            <small>Mostly COD payouts from couriers</small>
          </div>
          <div className="card t3">
            <span>Expense this month</span>
            <b className="num">{tk(o.month.expense)}</b>
            <small>{tk(o.month.plExpense)} of it counts against profit</small>
          </div>
          <div className="card t3 dark">
            <span>{net >= 0 ? 'Money left this month' : 'Spent more than came in'}</span>
            <b className="num">{tk(net)}</b>
            <small>Income − expense</small>
          </div>
        </div>
        <div className="acc-row">
          {o.accounts
            .filter((a) => a.isActive)
            .map((a) => (
              <Link
                key={a.id}
                className="card acc-mini"
                href={`/admin/accounts/cash-book?account=${a.id}`}
              >
                <i className="acc-ic" style={{ '--k': KIND_COLOUR[a.kind] } as React.CSSProperties}>
                  <Icon name={KIND_ICON[a.kind]} />
                </i>
                <span>
                  <span>{a.name}</span>
                  <small>{KIND_LABEL[a.kind]}</small>
                </span>
                <b className="num">{tk(a.balance)}</b>
              </Link>
            ))}
        </div>
        <div className="dgrid2">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="card dc">
              <div className="dc-h">
                <h3>Money to receive</h3>
                <span className="small muted num">{ship ? tk(inTransit + payout) : '—'}</span>
              </div>
              {ship ? (
                <div className="fo-list">
                  <Row
                    label="With couriers"
                    note="Parcels on the way, COD not collected yet"
                    value={inTransit}
                    href="/admin/shipments"
                  />
                  <Row
                    label="Delivered, payout not received"
                    note={`${payoutParcels} parcels · after courier charge`}
                    value={payout}
                    href="/admin/shipments"
                  />
                </div>
              ) : (
                <p className="small muted" style={{ margin: 0 }}>
                  Courier money is shown to staff who can open Orders.
                </p>
              )}
            </div>
            <div className="card dc">
              <div className="dc-h">
                <h3>Money to pay</h3>
                <span className="small muted num">{tk(salaryLeft + billLeft + supplierDue)}</span>
              </div>
              <div className="fo-list">
                <Row
                  label="Salary left this month"
                  note={`${payroll.employees.filter((e) => e.isActive && e.left).length} employees not fully paid`}
                  value={salaryLeft}
                  href="/admin/accounts/salary"
                />
                <Row
                  label="Rent & bills not paid"
                  note={`${unpaidBills.length} bills this month`}
                  value={billLeft}
                  href="/admin/accounts/salary"
                />
                <Row
                  label="Supplier due"
                  note={`${owed} supplier${owed === 1 ? '' : 's'} you owe`}
                  value={supplierDue}
                  href="/admin/accounts/suppliers"
                />
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="card dc">
              <div className="dc-h">
                <h3>Where the money went</h3>
                <span className="small muted">Last 30 days</span>
              </div>
              <div className="clist">
                {spent.length ? (
                  spent.map((c) => (
                    <div
                      className="crow"
                      style={{ gridTemplateColumns: '130px 1fr 84px' }}
                      key={c.label}
                    >
                      <b className="small">{c.label}</b>
                      <span className="pipe-b">
                        <i style={{ width: `${(c.amount / cmax) * 100}%` }}></i>
                      </span>
                      <b className="num small" style={{ textAlign: 'right' }}>
                        {tk(c.amount)}
                      </b>
                    </div>
                  ))
                ) : (
                  <div className="empty">No expenses yet</div>
                )}
              </div>
            </div>
            <div className="card dc">
              <div className="dc-h">
                <h3>Latest entries</h3>
                <Link className="linkbtn" href="/admin/accounts/transactions">
                  See all
                </Link>
              </div>
              <div className="fo-list">
                {o.recent.length ? (
                  o.recent.slice(0, 8).map((e) => (
                    <div className="fo-row" key={e.id}>
                      <span>
                        <b className="small">{e.categoryLabel}</b>
                        <small>
                          {new Date(`${e.date}T12:00:00+06:00`).toLocaleDateString('en-GB', {
                            day: 'numeric',
                            month: 'short',
                            timeZone: 'Asia/Dhaka',
                          })}{' '}
                          · {e.account.name}
                          {e.note ? ` · ${e.note}` : ''}
                        </small>
                      </span>
                      <b
                        className="num"
                        style={{ color: e.type === 'income' ? 'var(--ok)' : 'var(--ink)' }}
                      >
                        {e.type === 'income' ? '+' : e.type === 'expense' ? '−' : ''}
                        {tk(e.amount)}
                      </b>
                    </div>
                  ))
                ) : (
                  <div className="empty">Nothing recorded yet</div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
