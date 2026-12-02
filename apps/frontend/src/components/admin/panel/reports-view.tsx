'use client';

import {
  type DashboardOverview,
  ORDER_STATUS_LABELS,
  type OrderStatusName,
  REPORT_PERIODS,
  REPORT_TABS,
  type ReportPage,
  type ReportTab,
} from '@ehans/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Icon } from '../demo-icon';
import { MissingCostNotice } from '../header-notice';
import { Kpi } from './ops-pages';
import { tk, ToastProvider, useCopy } from './panel-ui';

const weekday = (day: string) =>
  new Date(`${day}T00:00:00+06:00`).toLocaleDateString('en-GB', {
    weekday: 'short',
    timeZone: 'Asia/Dhaka',
  });

/** Status colours of the dashboard bar (demo pageDashboard). */
const STATUS_COLOUR: Record<OrderStatusName, string> = {
  pending: 'var(--info)',
  confirmed: 'var(--ok)',
  no_answer: '#D9822B',
  follow_up: 'var(--warn)',
  ready: 'color-mix(in srgb,var(--violet) 55%,var(--surface))',
  shipped: 'var(--violet)',
  delivered: 'color-mix(in srgb,var(--ok) 65%,#000)',
  partial: '#3A9E9A',
  returned: 'var(--slate)',
  fake: '#8E2C38',
  cancelled: 'var(--bad)',
};

/** The missing-cost warning, in the top bar. */
function CostWarning({ n }: { n: number }) {
  return <MissingCostNotice n={n} />;
}

// ---------------------------------------------------------------- Dashboard

function OrdersChart({ days }: { days: DashboardOverview['days'] }) {
  const W = 640;
  const H = 230;
  const pad = 34;
  const max = Math.max(1, ...days.map((d) => d.orders));
  const bw = (W - pad * 2) / days.length;
  const y = (v: number) => H - 28 - (v / max) * (H - 60);
  const ticks = [...new Set([0, Math.ceil(max / 2), max])];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Orders in the last 7 days">
      {ticks.map((t) => (
        <g key={t}>
          <line
            x1={pad}
            x2={W - 8}
            y1={y(t)}
            y2={y(t)}
            stroke="var(--line)"
            strokeDasharray={t ? '3 4' : undefined}
          />
          <text x={pad - 8} y={y(t) + 4} textAnchor="end" fontSize={11} fill="var(--muted)">
            {t}
          </text>
        </g>
      ))}
      {days.map((d, i) => {
        const x = pad + i * bw + bw * 0.18;
        const w = bw * 0.64;
        const last = i === days.length - 1;
        return (
          <g key={d.day}>
            <rect
              x={x}
              y={y(d.orders)}
              width={w}
              height={y(0) - y(d.orders)}
              rx={5}
              fill={last ? 'var(--brand)' : 'color-mix(in srgb,var(--brand) 28%,var(--surface))'}
            />
            <rect
              x={x + w * 0.25}
              y={y(d.delivered)}
              width={w * 0.5}
              height={y(0) - y(d.delivered)}
              rx={3}
              fill="var(--ok)"
              opacity={0.85}
            />
            <text
              x={x + w / 2}
              y={y(d.orders) - 6}
              textAnchor="middle"
              fontSize={12}
              fontWeight={700}
              fill="var(--ink)"
            >
              {d.orders}
            </text>
            <text
              x={x + w / 2}
              y={H - 8}
              textAnchor="middle"
              fontSize={11.5}
              fill="var(--muted)"
              fontWeight={last ? 700 : 500}
            >
              {last ? 'Today' : weekday(d.day)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function Tile({
  href,
  label,
  value,
  hint,
  color,
}: {
  href: string;
  label: string;
  value: string;
  hint: string;
  color?: string;
}) {
  return (
    <Link
      href={href}
      className="card fin-tile"
      style={{ color: 'inherit', textDecoration: 'none' }}
    >
      <span className="small muted">{label}</span>
      <b className="num" style={color ? { color } : undefined}>
        {value}
      </b>
      <span className="small muted">{hint}</span>
    </Link>
  );
}

export function DashboardView({ d, ordersHref }: { d: DashboardOverview; ordersHref: boolean }) {
  const k = d.kpis;
  const kpis: [string, string, string, string, string][] = [
    [
      "Today's orders",
      String(k.todayOrders),
      `${tk(k.todayValue)} order value`,
      'var(--brand)',
      'bag',
    ],
    [
      'Waiting to confirm',
      String(k.waiting),
      `${k.noAnswer} call not received · ${k.followUp} follow up`,
      'var(--info)',
      'phone',
    ],
    [
      'Shipped',
      String(k.shipped),
      `${tk(k.codToCollect)} COD to collect`,
      'var(--violet)',
      'truck',
    ],
    [
      'Delivery success',
      `${k.deliverySuccess}%`,
      `${k.delivered} delivered · ${k.returned} returned`,
      'var(--ok)',
      'check',
    ],
    ['Sales value', tk(k.salesValue), 'Excludes cancelled and returned', 'var(--warn)', 'cash'],
    [
      'Duplicate alerts',
      String(k.duplicates),
      'Open orders with same phone or IP',
      'var(--bad)',
      'dup',
    ],
  ];
  const f = d.finance;
  const total = d.statuses.reduce((n, s) => n + s.count, 0);
  const topMax = d.bestSellers[0]?.quantity ?? 1;
  const open = (number: string) => (ordersHref ? `/admin/orders?q=${number}` : '#');

  return (
    <>
      <CostWarning n={d.missingCost} />
      <div className="kpis">
        {kpis.map(([l, v, h, c, i]) => (
          <Kpi key={l} label={l} value={v} hint={h} color={c} icon={i} />
        ))}
      </div>
      <div className="fin-strip">
        <Tile
          href="/admin/accounts/profit-loss"
          label="Net profit · 7 days"
          value={tk(f.profit7)}
          hint={`on ${tk(f.revenue7)} sales`}
          color={f.profit7 >= 0 ? 'var(--ok)' : 'var(--bad)'}
        />
        <Tile
          href="/admin/accounts/transactions"
          label="Ad spend · 7 days"
          value={tk(f.ads7)}
          hint={`ROAS ${f.ads7 ? (f.revenue7 / f.ads7).toFixed(1) : '—'}×`}
        />
        <Tile
          href="/admin/shipments"
          label="Money with couriers"
          value={tk(f.withCouriers)}
          hint={`${tk(f.readyForPayout)} ready for payout`}
        />
        <Tile
          href="/admin/fraud-checker"
          label="Unchecked new orders"
          value={String(f.unchecked)}
          hint="Open fraud checker"
        />
      </div>
      <div className="dgrid">
        <div className="card chart-card">
          <div
            className="row"
            style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}
          >
            <h2 className="section-title">Orders in the last 7 days</h2>
            <div className="legend">
              <span>
                <i style={{ background: 'var(--brand)' }}></i>Orders placed
              </span>
              <span>
                <i style={{ background: 'var(--ok)' }}></i>Delivered
              </span>
            </div>
          </div>
          <OrdersChart days={d.days} />
        </div>
        <div className="card chart-card">
          <h2 className="section-title">Needs attention</h2>
          <div className="list" style={{ marginTop: 6 }}>
            {d.attention.length ? (
              d.attention.map((a, i) => (
                <div key={i} className="li">
                  <span style={{ color: a.kind === 'dup' ? 'var(--warn)' : 'var(--bad)' }}>
                    <Icon name={a.kind === 'dup' ? 'dup' : a.kind === 'blocked' ? 'ban' : 'box'} />
                  </span>
                  <span style={{ flex: 1, fontSize: 13 }}>{a.text}</span>
                  <Link className="btn sm" href={a.number ? open(a.number) : '/admin/inventory'}>
                    {a.number ? 'Open' : 'View'}
                  </Link>
                </div>
              ))
            ) : (
              <div className="empty">All clear.</div>
            )}
          </div>
        </div>
      </div>
      <div className="dgrid">
        <div className="card chart-card">
          <h2 className="section-title">Order status</h2>
          {total ? (
            <>
              <div className="stack">
                {d.statuses.map((s) => (
                  <span
                    key={s.status}
                    title={`${ORDER_STATUS_LABELS[s.status]}: ${s.count}`}
                    style={{ flex: s.count, background: STATUS_COLOUR[s.status] }}
                  ></span>
                ))}
              </div>
              <div className="legend">
                {d.statuses.map((s) => (
                  <span key={s.status}>
                    <i style={{ background: STATUS_COLOUR[s.status] }}></i>
                    {ORDER_STATUS_LABELS[s.status]}{' '}
                    <b className="num" style={{ color: 'var(--ink)' }}>
                      {s.count}
                    </b>
                  </span>
                ))}
              </div>
            </>
          ) : (
            <div className="empty" style={{ padding: 20 }}>
              No orders in the last 30 days.
            </div>
          )}
          <h2 className="section-title" style={{ marginTop: 20 }}>
            Team performance
          </h2>
          <table className="simple" style={{ marginTop: 6 }}>
            <thead>
              <tr>
                <th>Team</th>
                <th>Handled</th>
                <th>Confirmed+</th>
                <th>Cancelled</th>
                <th>Confirm rate</th>
              </tr>
            </thead>
            <tbody>
              {d.team.length ? (
                d.team.map((t) => {
                  const rate = t.handled ? Math.round((t.confirmed / t.handled) * 100) : 0;
                  return (
                    <tr key={t.id ?? 'none'}>
                      <td>
                        <b>{t.name}</b>
                      </td>
                      <td className="num">{t.handled}</td>
                      <td className="num">{t.confirmed}</td>
                      <td className="num">{t.cancelled}</td>
                      <td>
                        <div className="row">
                          <div className="bar" style={{ flex: 1, minWidth: 60 }}>
                            <i style={{ width: `${rate}%`, background: 'var(--ok)' }}></i>
                          </div>
                          <span className="num small">{rate}%</span>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={5}>
                    <div className="empty" style={{ padding: 20 }}>
                      No orders yet.
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="card chart-card">
          <h2 className="section-title">Best sellers</h2>
          <div className="list" style={{ marginTop: 6 }}>
            {d.bestSellers.length ? (
              d.bestSellers.map((p) => (
                <div key={p.productId} className="li">
                  <div className="thumb">{p.image ? <img src={p.image} alt="" /> : null}</div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{p.name}</div>
                    <div className="bar" style={{ marginTop: 5 }}>
                      <i
                        style={{
                          width: `${(p.quantity / topMax) * 100}%`,
                          background: 'var(--brand)',
                        }}
                      ></i>
                    </div>
                  </div>
                  <b className="num">{p.quantity}</b>
                </div>
              ))
            ) : (
              <div className="empty">No sales yet.</div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- Reports

const cell = (v: string | number | null, kind: string) =>
  v === null
    ? '—'
    : kind === 'money'
      ? tk(Number(v))
      : kind === 'pct'
        ? `${v}%`
        : typeof v === 'number'
          ? v.toLocaleString('en-IN')
          : v;

export function ReportsView({ r }: { r: ReportPage }) {
  return (
    <ToastProvider>
      <Reports r={r} />
    </ToastProvider>
  );
}

const shortDay = (day: string, year: boolean) =>
  new Date(`${day}T00:00:00+06:00`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    ...(year ? { year: 'numeric' } : {}),
    timeZone: 'Asia/Dhaka',
  });

/** "Today", "7 days", "1 year" or "3 Nov – 18 Nov 2026" for a custom range. */
function periodLabel(r: ReportPage): string {
  if (r.days === 1) return 'Today';
  if (r.days === 365) return '1 year';
  if (r.days) return `${r.days} days`;
  if (r.from === r.to) return shortDay(r.from, true);
  return `${shortDay(r.from, r.from.slice(0, 4) !== r.to.slice(0, 4))} – ${shortDay(r.to, true)}`;
}

function Reports({ r }: { r: ReportPage }) {
  const copy = useCopy();
  const router = useRouter();
  const s = r.summary;
  const [picking, setPicking] = useState(r.days === null);
  const [from, setFrom] = useState(r.from);
  const [to, setTo] = useState(r.to);
  const todayKey = r.today;
  const range = r.days === null ? `from=${r.from}&to=${r.to}` : `days=${r.days}`;
  const tabHref = (tab: ReportTab) => `/admin/reports?tab=${tab}&${range}`;
  const periodHref = (days: number) => `/admin/reports?tab=${r.tab}&days=${days}`;
  const label = periodLabel(r);
  const csv = () => {
    const esc = (x: string) => `"${x.replace(/"/g, "'")}"`;
    return [
      r.head.map((h) => h.label),
      ...r.rows.map((row) => row.map((v) => (v === null ? '' : String(v)))),
    ]
      .map((line) => line.map(esc).join(','))
      .join('\n');
  };

  return (
    <>
      <CostWarning n={r.missingCost} />
      <div
        className="row wrap"
        style={{ justifyContent: 'flex-end', alignItems: 'center', gap: 8, marginBottom: 14 }}
      >
        {picking ? (
          <form
            className="row wrap"
            style={{ alignItems: 'center', gap: 6 }}
            onSubmit={(e) => {
              e.preventDefault();
              if (!from || !to) return;
              const [a, b] = from <= to ? [from, to] : [to, from];
              router.push(`/admin/reports?tab=${r.tab}&from=${a}&to=${b}`);
            }}
          >
            <input
              type="date"
              className="inp"
              style={{ width: 'auto', padding: '5px 8px' }}
              aria-label="From"
              value={from}
              max={todayKey}
              onChange={(e) => setFrom(e.target.value)}
              required
            />
            <span className="small muted">to</span>
            <input
              type="date"
              className="inp"
              style={{ width: 'auto', padding: '5px 8px' }}
              aria-label="To"
              value={to}
              max={todayKey}
              onChange={(e) => setTo(e.target.value)}
              required
            />
            <button type="submit" className="btn sm primary">
              Apply
            </button>
          </form>
        ) : null}
        <div className="seg">
          {REPORT_PERIODS.map((p) => (
            <Link
              key={p}
              href={periodHref(p)}
              className={r.days === p ? 'on' : ''}
              onClick={() => setPicking(false)}
            >
              {p === 1 ? 'Today' : p === 365 ? '1 year' : `${p} days`}
            </Link>
          ))}
          <button
            type="button"
            className={r.days === null || picking ? 'on' : ''}
            onClick={() => setPicking((v) => !v || r.days === null)}
          >
            Custom
          </button>
        </div>
      </div>
      <div className="kpis" style={{ gridTemplateColumns: 'repeat(4,minmax(0,1fr))' }}>
        <Kpi
          label={`Sales · ${label}`}
          icon="cash"
          value={tk(s.sales)}
          hint={`${s.delivered} delivered orders`}
          color="var(--info)"
        />
        <Kpi
          label={`Net profit · ${label}`}
          icon="check"
          value={tk(s.profit)}
          hint={`${s.sales ? Math.round((s.profit / s.sales) * 100) : 0}% margin`}
          color="var(--ok)"
        />
        <Kpi
          label="Return rate"
          icon="undo"
          value={`${s.delivered + s.returned ? Math.round((s.returned / (s.delivered + s.returned)) * 100) : 0}%`}
          hint={`${s.returned} parcels returned`}
          color="var(--bad)"
        />
        <Kpi
          label="Average order"
          icon="bag"
          value={tk(s.delivered ? Math.round(s.sales / s.delivered) : 0)}
          hint="Delivered orders"
          color="var(--warn)"
        />
      </div>
      <div className="tabs">
        {(Object.keys(REPORT_TABS) as ReportTab[]).map((t) => (
          <Link key={t} href={tabHref(t)} className={r.tab === t ? 'on' : ''}>
            {REPORT_TABS[t]}
          </Link>
        ))}
      </div>
      <div className="card">
        <div className="m-head">
          <div className="grow">
            <h3 style={{ fontSize: 17 }}>{REPORT_TABS[r.tab]} report</h3>
            {r.note ? <div className="small muted">{r.note}</div> : null}
          </div>
          <button
            type="button"
            className="btn sm"
            onClick={() => copy(csv(), 'Report copied as CSV')}
          >
            <Icon name="copy" />
            Copy CSV
          </button>
        </div>
        <div className="tbl-wrap">
          <table className="simple" style={{ minWidth: 760 }}>
            <thead>
              <tr>
                {r.head.map((h, i) => (
                  <th key={h.label} style={i ? { textAlign: 'right' } : undefined}>
                    {h.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.rows.length ? (
                r.rows.map((row, n) => (
                  <tr key={n}>
                    {row.map((v, i) => (
                      <td
                        key={i}
                        className={i ? 'num' : undefined}
                        style={
                          i
                            ? {
                                textAlign: 'right',
                                color:
                                  r.head[i]!.label.toLowerCase().includes('profit') &&
                                  typeof v === 'number' &&
                                  v < 0
                                    ? 'var(--bad)'
                                    : undefined,
                              }
                            : { fontWeight: 700 }
                        }
                      >
                        {cell(v, r.head[i]!.kind)}
                      </td>
                    ))}
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={r.head.length}>
                    <div className="empty">No data.</div>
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
