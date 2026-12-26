import {
  type AdminCustomerRow,
  type AdminPage,
  canManage,
  type CustomerSort,
  fraudRisk,
  type LegacyCustomersSummary,
} from '@ehans/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon } from '@/components/admin/demo-icon';
import { fmtPhone, tk } from '@/components/admin/panel/fmt';
import { FilterSelect, Pager, SearchBox } from '@/components/admin/products/list-ui';
import { timeAgo } from '@/lib/admin/format';
import { LegacyCustomersImport } from '@/components/admin/legacy-customers-import';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Customers' };

/** Courier success colours (same as the order panel's fraud levels). */
const LEVEL = {
  safe: { c: 'var(--ok)', bg: 'var(--ok-soft)' },
  watch: { c: 'var(--warn)', bg: 'var(--warn-soft)' },
  risky: { c: 'var(--bad)', bg: 'var(--bad-soft)' },
  new: { c: 'var(--info)', bg: 'var(--info-soft)' },
} as const;

/** Demo pageCustomers: everyone who ordered, grouped by mobile number. */
export default async function CustomersPage({ searchParams }: PageProps<'/admin/customers'>) {
  const sp = await searchParams;
  const q = typeof sp.q === 'string' ? sp.q.trim().slice(0, 100) : '';
  const sort: CustomerSort = sp.sort === 'spent' ? 'spent' : 'recent';
  const page = Math.max(1, Number(sp.page) || 1);
  const filters: Record<string, string> = {
    ...(q ? { q } : {}),
    ...(sort === 'spent' ? { sort } : {}),
  };
  const query = new URLSearchParams({ sort, ...(q ? { q } : {}), page: String(page) });
  const [customers, legacy, user] = await Promise.all([
    adminApi<AdminPage<AdminCustomerRow>>(`/customers?${query.toString()}`),
    adminApi<LegacyCustomersSummary>('/legacy-customers'),
    getCurrentAdmin(),
  ]);

  return (
    <>
      <LegacyCustomersImport summary={legacy} manage={canManage(user, 'customers')} />
      <form method="get" action="/admin/customers" className="toolbar">
        <SearchBox
          q={q}
          placeholder="Search customers by name, phone or email"
          clearHref={sort === 'spent' ? '/admin/customers?sort=spent' : '/admin/customers'}
        />
        {sort === 'spent' ? <input type="hidden" name="sort" value="spent" /> : null}
        <FilterSelect
          name="sort"
          value={sort === 'spent' ? 'spent' : ''}
          basePath="/admin/customers"
          query={filters}
          label="Sort"
        >
          <option value="">Most recent order</option>
          <option value="spent">Top spenders</option>
        </FilterSelect>
      </form>

      <div className="card">
        <div className="tbl-wrap">
          <table className="simple" style={{ minWidth: 900 }}>
            <thead>
              <tr>
                <th>Customer</th>
                <th>Location</th>
                <th>Orders</th>
                <th>Delivered value</th>
                <th>Courier success</th>
                <th>Last order</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {customers.items.map((c) => {
                const digits = c.phone.replace(/\D/g, '').replace(/^88(?=01)/, '');
                const level = c.courier ? LEVEL[fraudRisk(c.courier)] : null;
                return (
                  <tr key={c.phone}>
                    <td>
                      <div className="cname">
                        <Link href={`/admin/customers/${encodeURIComponent(c.phone)}`}>
                          {c.name}
                        </Link>
                        {c.blocked ? <span className="tag blocked">Blocked</span> : null}
                      </div>
                      <div className="phone">
                        <span className="n">{fmtPhone(c.phone)}</span>
                        <a className="ibtn sm call" href={`tel:+88${digits}`} title="Call">
                          <Icon name="phone" />
                        </a>
                        <a
                          className="ibtn sm wa"
                          href={`https://wa.me/88${digits}`}
                          target="_blank"
                          rel="noopener"
                          title="WhatsApp"
                        >
                          <Icon name="wa" />
                        </a>
                      </div>
                    </td>
                    <td className="small">
                      {c.address}
                      <div className="muted">{c.city}</div>
                    </td>
                    <td>
                      <b className="num">{c.ordersCount}</b>
                      <div className="small muted">{tk(c.spent)} ordered</div>
                    </td>
                    <td className="num">
                      <b>{tk(c.delivered)}</b>
                    </td>
                    <td>
                      {c.courier && level ? (
                        <span
                          className="pill"
                          style={{ background: level.bg, color: level.c }}
                          title={`${c.courier.totalParcels} parcels with couriers`}
                        >
                          {c.courier.successRatio === null ? 'New' : `${c.courier.successRatio}%`}
                        </span>
                      ) : (
                        <span className="small muted">Not checked</span>
                      )}
                    </td>
                    <td className="small muted">{timeAgo(c.lastOrderAt)}</td>
                    <td>
                      <Link
                        className="btn sm"
                        href={`/admin/orders?q=${encodeURIComponent(c.phone)}`}
                      >
                        View orders
                      </Link>
                    </td>
                  </tr>
                );
              })}
              {customers.items.length ? null : (
                <tr>
                  <td colSpan={7}>
                    <div className="empty">{q ? 'No customer found.' : 'No customers yet.'}</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <Pager {...customers} basePath="/admin/customers" query={filters} />
    </>
  );
}
