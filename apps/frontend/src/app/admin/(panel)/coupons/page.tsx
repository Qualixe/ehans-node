import {
  type AdminCoupon,
  type CouponState,
  type CouponStateFilter,
  canManage,
} from '@ehans/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { DeleteButton, ReadOnlyNotice } from '@/components/admin/feedback';
import { AdminIcon } from '@/components/admin/icon';
import { PageHeader } from '@/components/admin/ui';
import { money } from '@/lib/admin/format';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { deleteCoupon, setCouponActive } from './actions';

export const metadata: Metadata = { title: 'Coupons' };

const TABS: [CouponStateFilter, string][] = [
  ['all', 'All'],
  ['active', 'Active'],
  ['scheduled', 'Scheduled'],
  ['expired', 'Expired'],
  ['used_up', 'Used up'],
  ['disabled', 'Off'],
];

const STATE_BADGES: Record<CouponState, [string, string]> = {
  active: ['Active', 'bg-emerald-500/10 text-emerald-400 ring-emerald-500/20'],
  scheduled: ['Scheduled', 'bg-blue-500/10 text-blue-400 ring-blue-500/20'],
  expired: ['Expired', 'bg-slate-500/10 text-slate-400 ring-slate-500/20'],
  used_up: ['Used up', 'bg-amber-500/10 text-amber-400 ring-amber-500/20'],
  disabled: ['Off', 'bg-rose-500/10 text-rose-400 ring-rose-500/20'],
};

const dhaka = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', {
    timeZone: 'Asia/Dhaka',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

function discountText(c: AdminCoupon): string {
  if (c.kind === 'percent') {
    return `${c.value}% off${c.maxDiscount ? ` (up to ${money(c.maxDiscount)})` : ''}`;
  }
  if (c.kind === 'fixed') return `${money(c.value)} off`;
  return 'Free delivery';
}

function datesText(c: AdminCoupon): string {
  if (!c.startsAt && !c.endsAt) return 'No end date';
  if (c.startsAt && c.endsAt) return `${dhaka(c.startsAt)} → ${dhaka(c.endsAt)}`;
  return c.startsAt ? `From ${dhaka(c.startsAt)}` : `Until ${dhaka(c.endsAt!)}`;
}

/** Marketing → Coupons: discount codes customers type at checkout. */
export default async function CouponsPage({ searchParams }: PageProps<'/admin/coupons'>) {
  const sp = await searchParams;
  const state = TABS.some(([v]) => v === sp.state) ? (sp.state as CouponStateFilter) : 'all';
  const q = typeof sp.q === 'string' ? sp.q.slice(0, 60) : '';
  const query = new URLSearchParams({ state, ...(q ? { q } : {}) });
  const [user, coupons] = await Promise.all([
    getCurrentAdmin(),
    adminApi<AdminCoupon[]>(`/coupons?${query.toString()}`),
  ]);
  const manage = canManage(user, 'marketing');
  const returnTo = `/admin/coupons?${query.toString()}`;

  return (
    <>
      {manage ? null : <ReadOnlyNotice />}
      <PageHeader
        title="Coupons"
        description="Discount codes customers type at checkout and in the Buy now popup."
      >
        {manage ? (
          <Link href="/admin/coupons/create" className="admin-btn-primary">
            <AdminIcon name="plus" className="size-4" /> Create coupon
          </Link>
        ) : null}
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {TABS.map(([value, label]) => (
            <Link
              key={value}
              href={`/admin/coupons?state=${value}${q ? `&q=${encodeURIComponent(q)}` : ''}`}
              className={`rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 ${state === value ? 'bg-blue-600 text-white ring-blue-600' : 'text-slate-300 ring-ink-600 hover:bg-ink-800'}`}
            >
              {label}
            </Link>
          ))}
        </div>
        <form className="flex gap-2" action="/admin/coupons">
          <input type="hidden" name="state" value={state} />
          <input
            name="q"
            defaultValue={q}
            placeholder="Search code or note"
            className="admin-input w-56"
            aria-label="Search coupons"
          />
          <button type="submit" className="admin-btn-secondary">
            <AdminIcon name="search" className="size-4" />
            <span className="sr-only">Search</span>
          </button>
        </form>
      </div>

      <div className="admin-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Discount</th>
                <th>Minimum</th>
                <th>Used</th>
                <th>Given</th>
                <th>Dates</th>
                <th>Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {coupons.length ? (
                coupons.map((c) => {
                  const [label, badge] = STATE_BADGES[c.state];
                  return (
                    <tr key={c.id}>
                      <td>
                        <Link
                          href={`/admin/coupons/${c.id}/edit`}
                          className="font-mono font-semibold text-fg hover:text-blue-300"
                        >
                          {c.code}
                        </Link>
                        {c.description ? (
                          <p className="mt-0.5 text-xs text-slate-500">{c.description}</p>
                        ) : null}
                      </td>
                      <td className="text-slate-300">{discountText(c)}</td>
                      <td className="text-slate-400">
                        {c.minSubtotal ? money(c.minSubtotal) : '—'}
                      </td>
                      <td className="text-slate-300">
                        {c.used}
                        {c.usageLimit ? (
                          <span className="text-slate-500"> / {c.usageLimit}</span>
                        ) : null}
                        {c.perCustomerLimit ? (
                          <p className="text-xs text-slate-500">
                            {c.perCustomerLimit} per customer
                          </p>
                        ) : null}
                      </td>
                      <td className="text-slate-300">{money(c.discountGiven)}</td>
                      <td className="text-xs text-slate-400">{datesText(c)}</td>
                      <td>
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${badge}`}
                        >
                          {label}
                        </span>
                      </td>
                      <td>
                        <div className="flex items-center justify-end gap-1">
                          {manage ? (
                            <form action={setCouponActive.bind(null, c.id, !c.isActive, returnTo)}>
                              <button
                                type="submit"
                                className="rounded-lg px-2.5 py-1 text-xs font-medium text-slate-300 ring-1 ring-ink-600 hover:bg-ink-700"
                              >
                                {c.isActive ? 'Switch off' : 'Switch on'}
                              </button>
                            </form>
                          ) : null}
                          <Link
                            href={`/admin/coupons/${c.id}/edit`}
                            className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-ink-700 hover:text-fg"
                            title={manage ? 'Edit' : 'View'}
                          >
                            <AdminIcon name={manage ? 'edit' : 'eye'} className="size-4" />
                          </Link>
                          {manage ? (
                            <DeleteButton
                              action={deleteCoupon.bind(null, c.id, returnTo)}
                              iconOnly
                              confirm={`Delete coupon ${c.code}?`}
                            />
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    {state === 'all' && !q ? 'No coupons yet.' : 'No coupons match.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
