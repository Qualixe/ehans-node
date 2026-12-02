import {
  type AdminCoupon,
  type CouponState,
  type CouponStateFilter,
  canManage,
} from '@ehans/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { DiscountTabs } from '@/components/admin/coupons/discount-tabs';
import { Icon } from '@/components/admin/demo-icon';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { Kpi } from '@/components/admin/panel/ops-pages';
import { tk } from '@/components/admin/panel/fmt';
import { ToastProvider } from '@/components/admin/panel/panel-ui';
import { CopyButton } from '@/components/admin/products/copy-button';
import { RemoveButton, SearchBox } from '@/components/admin/products/list-ui';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { deleteCoupon, setCouponActive } from './actions';

export const metadata: Metadata = { title: 'Discounts & coupons' };

const TABS: [CouponStateFilter, string][] = [
  ['all', 'All'],
  ['active', 'Active'],
  ['scheduled', 'Scheduled'],
  ['expired', 'Expired'],
  ['used_up', 'Used up'],
  ['disabled', 'Off'],
];

const STATE_PILL: Record<CouponState, [string, string]> = {
  active: ['Active', 't-confirmed'],
  scheduled: ['Scheduled', 't-new'],
  expired: ['Expired', 't-returned'],
  used_up: ['Used up', 't-hold'],
  disabled: ['Paused', 't-cancelled'],
};

const day = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', {
    timeZone: 'Asia/Dhaka',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

function discountText(c: AdminCoupon): string {
  if (c.kind === 'percent') {
    return `${c.value}% off${c.maxDiscount ? ` (up to ${tk(c.maxDiscount)})` : ''}`;
  }
  if (c.kind === 'fixed') return `${tk(c.value)} off`;
  return 'Free delivery';
}

/** Module-level helpers: reading the clock is not allowed while rendering. */
const WEEK = 7 * 86_400_000;
const endsWithinWeek = (c: AdminCoupon) =>
  c.state === 'active' && !!c.endsAt && new Date(c.endsAt).getTime() < Date.now() + WEEK;

function datesText(c: AdminCoupon): string {
  const now = Date.now();
  if (c.endsAt)
    return `${new Date(c.endsAt).getTime() < now ? 'Expired' : 'Ends'} ${day(c.endsAt)}`;
  if (c.startsAt) return `Starts ${day(c.startsAt)}`;
  return 'No end date';
}

/** Demo pageDiscounts → Coupon codes: codes customers type at checkout and in Buy now. */
export default async function CouponsPage({ searchParams }: PageProps<'/admin/coupons'>) {
  const sp = await searchParams;
  const state = TABS.some(([v]) => v === sp.state) ? (sp.state as CouponStateFilter) : 'all';
  const q = typeof sp.q === 'string' ? sp.q.trim().slice(0, 60) : '';
  const [user, all] = await Promise.all([
    getCurrentAdmin(),
    adminApi<AdminCoupon[]>(`/coupons?state=all${q ? `&q=${encodeURIComponent(q)}` : ''}`),
  ]);
  const manage = canManage(user, 'marketing');
  const coupons = state === 'all' ? all : all.filter((c) => c.state === state);
  const returnTo = `/admin/coupons?state=${state}${q ? `&q=${encodeURIComponent(q)}` : ''}`;
  const used = all.reduce((n, c) => n + c.used, 0);
  const given = all.reduce((n, c) => n + c.discountGiven, 0);
  const expiring = all.filter(endsWithinWeek).length;
  const tabHref = (s: CouponStateFilter) =>
    `/admin/coupons?state=${s}${q ? `&q=${encodeURIComponent(q)}` : ''}`;

  return (
    <ToastProvider>
      <DiscountTabs on="coupons" coupons={all.length} offers={null} />
      {manage ? null : <ReadOnlyNotice />}
      <div className="kpis" style={{ gridTemplateColumns: 'repeat(4,minmax(0,1fr))' }}>
        <Kpi
          label="Active coupons"
          icon="check"
          value={String(all.filter((c) => c.state === 'active').length)}
          hint={`${all.length} in total`}
          color="var(--ok)"
        />
        <Kpi
          label="Times used"
          icon="bag"
          value={String(used)}
          hint="Cancelled and returned orders give their use back"
          color="var(--brand)"
        />
        <Kpi
          label="Avg discount given"
          icon="cash"
          value={used ? tk(given / used) : '—'}
          hint={`${tk(given)} in total`}
          color="var(--warn)"
        />
        <Kpi
          label="Expiring this week"
          icon="hist"
          value={String(expiring)}
          hint="Extend or replace them"
          color="var(--info)"
        />
      </div>

      <div className="toolbar">
        <div className="tabs" style={{ marginBottom: 0, maxWidth: '100%' }}>
          {TABS.map(([value, label]) => (
            <Link
              key={value}
              href={tabHref(value)}
              className={state === value ? 'on' : undefined}
              style={{ textDecoration: 'none' }}
            >
              {label}
              <span className="c">
                {value === 'all' ? all.length : all.filter((c) => c.state === value).length}
              </span>
            </Link>
          ))}
        </div>
        <form method="get" action="/admin/coupons" className="row" style={{ flex: 1, gap: 8 }}>
          <input type="hidden" name="state" value={state} />
          <SearchBox
            q={q}
            placeholder="Search code or note"
            clearHref={tabHref(state).replace(/&q=.*/, '')}
          />
        </form>
        {manage ? (
          <Link href="/admin/coupons/create" className="btn primary">
            <Icon name="plus" />
            Create coupon
          </Link>
        ) : null}
      </div>

      {coupons.length ? (
        <div className="cp-grid">
          {coupons.map((c) => {
            const [label, cls] = STATE_PILL[c.state];
            const pct = c.usageLimit ? Math.min(100, (c.used / c.usageLimit) * 100) : null;
            return (
              <div key={c.id} className="card coupon">
                <div className="cp-top">
                  <div>
                    <div className="cp-code">{c.code}</div>
                    <div className="small muted">{c.description}</div>
                  </div>
                  <span className={`pill ${cls}`}>
                    <span className="dot"></span>
                    {label}
                  </span>
                </div>
                <div className="cp-val">{discountText(c)}</div>
                <div className="small muted">
                  Min order {tk(c.minSubtotal)} · {datesText(c)}
                  {c.perCustomerLimit ? ` · ${c.perCustomerLimit} per customer` : ''}
                </div>
                <div>
                  <div className="row small" style={{ justifyContent: 'space-between' }}>
                    <span>Used</span>
                    <b className="num">
                      {c.used}
                      {c.usageLimit ? ` / ${c.usageLimit}` : ' · no limit'}
                    </b>
                  </div>
                  {pct !== null ? (
                    <div className="bar" style={{ marginTop: 4 }}>
                      <i style={{ width: `${pct}%`, background: 'var(--brand)' }}></i>
                    </div>
                  ) : null}
                </div>
                <div className="row">
                  <CopyButton text={c.code} />
                  <Link className="btn sm" href={`/admin/coupons/${c.id}/edit`}>
                    <Icon name={manage ? 'edit' : 'note'} />
                    {manage ? 'Edit' : 'View'}
                  </Link>
                  {manage ? (
                    <form action={setCouponActive.bind(null, c.id, !c.isActive, returnTo)}>
                      <button type="submit" className="btn sm">
                        <Icon name={c.isActive ? 'pause' : 'check'} />
                        {c.isActive ? 'Pause' : 'Activate'}
                      </button>
                    </form>
                  ) : null}
                  <span style={{ flex: 1 }}></span>
                  {manage && c.used === 0 ? (
                    <RemoveButton
                      action={deleteCoupon.bind(null, c.id, returnTo)}
                      title="Delete coupon?"
                      text={`Delete coupon ${c.code}? This cannot be undone.`}
                    />
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card">
          <div className="empty">
            {state === 'all' && !q ? 'No coupons yet.' : 'No coupons match.'}
          </div>
        </div>
      )}
    </ToastProvider>
  );
}
