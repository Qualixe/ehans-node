'use client';

import {
  DASHBOARD_PRESET_LABELS,
  DASHBOARD_PRESETS,
  type DashboardDelta,
  type DashboardOverview,
  type DashboardPreset,
  type DashboardRacer,
} from '@ehans/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type CSSProperties, type ReactNode, useState } from 'react';
import { type DemoIconName, Icon } from '../demo-icon';
import { MissingCostNotice } from '../header-notice';
import { LineChart, LineLegend, smoothPath } from './line-chart';
import { Avatar, tk } from './panel-ui';

const DAY = (day: string, o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) =>
  new Date(`${day}T12:00:00+06:00`).toLocaleDateString('en-GB', { ...o, timeZone: 'Asia/Dhaka' });

const VS: Record<DashboardPreset, string> = {
  today: 'vs yesterday',
  yesterday: 'vs day before',
  '7d': 'vs prev 7d',
  '30d': 'vs prev 30d',
  thismonth: 'vs last month',
  lastmonth: 'vs month before',
  '6m': 'vs prev 6m',
  custom: 'vs before',
};

/** "▲ 12%" vs the period before (points for rates). */
function Delta({ d, points }: { d: DashboardDelta; points?: boolean }) {
  if (d.now === null || d.prev === null || (!points && !d.prev))
    return <span className="dl muted">no earlier data</span>;
  const diff = points ? d.now - d.prev : Math.round(((d.now - d.prev) / Math.abs(d.prev)) * 100);
  if (diff === 0) return <span className="dl flat">— same</span>;
  return (
    <span className={`dl ${diff > 0 ? 'up' : 'down'}`}>
      {diff > 0 ? '▲' : '▼'} {Math.abs(diff)}
      {points ? ' pts' : '%'}
    </span>
  );
}

/** Mini trend line under a KPI (demo mbars). */
function MiniLine({ vals, avg }: { vals: number[]; avg?: boolean }) {
  if (vals.length < 2) return null;
  let v = vals;
  if (v.length > 12) {
    const g = Math.ceil(v.length / 12);
    const out: number[] = [];
    for (let i = 0; i < v.length; i += g) {
      const c = v.slice(i, i + g);
      const s = c.reduce((a, b) => a + b, 0);
      out.push(avg ? s / c.length : s);
    }
    v = out;
  }
  const mx = Math.max(...v, 1);
  const mn = Math.min(0, ...v);
  const W = 120;
  const pts = v.map(
    (x, i) =>
      [2 + (i * (W - 6)) / (v.length - 1), 3 + ((mx - x) / (mx - mn || 1)) * 23] as [
        number,
        number,
      ],
  );
  return (
    <svg className="mbars" viewBox={`0 0 ${W} 30`} preserveAspectRatio="none" aria-hidden="true">
      <path
        d={smoothPath(pts, 1, 29)}
        fill="none"
        stroke="var(--brand)"
        strokeWidth="2.2"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

function Ring({ pct, color }: { pct: number | null; color: string }) {
  const R = 22;
  const C = 2 * Math.PI * R;
  const p = Math.max(0, Math.min(100, pct ?? 0));
  return (
    <svg viewBox="0 0 56 56" className="kh-ring" aria-hidden="true">
      <circle cx="28" cy="28" r={R} fill="none" stroke="var(--line)" strokeWidth="5" />
      <circle
        cx="28"
        cy="28"
        r={R}
        fill="none"
        stroke={color}
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={`${(C * p) / 100} ${C}`}
        transform="rotate(-90 28 28)"
      />
    </svg>
  );
}

export function Pager({
  n,
  per,
  page,
  setPage,
}: {
  n: number;
  per: number;
  page: number;
  setPage: (p: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(n / per));
  if (n <= per) return null;
  return (
    <div className="dpg">
      <span className="small muted num">
        {page * per + 1}–{Math.min(n, page * per + per)} of {n}
      </span>
      <span className="dpg-b">
        <button
          type="button"
          disabled={!page}
          onClick={() => setPage(page - 1)}
          aria-label="Previous"
        >
          ‹
        </button>
        {Array.from({ length: pages }, (_, i) => (
          <button
            key={i}
            type="button"
            className={i === page ? 'on' : ''}
            onClick={() => setPage(i)}
          >
            {i + 1}
          </button>
        ))}
        <button
          type="button"
          disabled={page >= pages - 1}
          onClick={() => setPage(page + 1)}
          aria-label="Next"
        >
          ›
        </button>
      </span>
    </div>
  );
}

const SOURCE_ICON: Record<string, [DemoIconName, string]> = {
  Website: ['globe', '#2F6DB0'],
  'Landing page': ['note', '#6A55B5'],
  Recovered: ['refresh', '#2E7D5B'],
  Facebook: ['fb', '#1877F2'],
  Google: ['google', '#D93025'],
  Instagram: ['insta', '#C13584'],
  TikTok: ['tiktok', '#25252B'],
  WhatsApp: ['wa', '#1F9D55'],
  'WP SMS': ['wa', '#1F9D55'],
  'WP Call': ['wa', '#1F9D55'],
  'Phone call': ['phone', '#5E6470'],
  'IP call': ['ipcall', '#2F6DB0'],
  'Night shift': ['moon', '#5B4FB5'],
  POS: ['pos', '#5E6470'],
};

const FLOW: Record<string, [string, string, string]> = {
  pending: ['Pending', 'var(--info)', 'pending'],
  confirmed: ['Confirmed', 'var(--ok)', 'confirmed'],
  follow_up: ['Follow up', 'var(--warn)', 'follow_up'],
  ready: ['Ready to ship', 'var(--violet)', 'ready'],
  shipped: ['Shipped', 'var(--info)', 'shipped'],
  cancelled: ['Cancelled', 'var(--bad)', 'cancelled'],
  blocked: ['Blocked', 'var(--bad)', 'blocked'],
  fake: ['Fake', 'var(--bad)', 'fake'],
};

/** One step of the order flow; opens that tab of the order list. */
function Stage({
  x,
  sub,
  sm,
  canOrders,
}: {
  x: { key: string; count: number; value: number };
  sub: string;
  sm?: boolean;
  canOrders: boolean;
}) {
  const [label, color, tab] = FLOW[x.key]!;
  const body = (
    <>
      <span className="tc num">{x.count}</span>
      <b>{label}</b>
      <small className="num">{sub}</small>
    </>
  );
  const props = {
    className: `tst ${sm ? 'sm' : ''}`,
    style: { '--k': color } as CSSProperties,
    title: `${label}: ${x.count} orders · ${tk(x.value)}`,
  };
  return canOrders ? (
    <Link href={`/admin/orders?tab=${tab}`} {...props}>
      {body}
    </Link>
  ) : (
    <span {...props}>{body}</span>
  );
}

/** A KPI card next to the sales hero (demo kh-c). */
function Small({
  label,
  icon,
  color,
  value,
  delta,
  vs,
  extra,
  line,
  tip,
  orders,
}: {
  label: string;
  icon: DemoIconName;
  color: string;
  value: string;
  delta: ReactNode;
  vs: string;
  extra?: ReactNode;
  line?: ReactNode;
  tip: string;
  /** the highlighted Orders card: today, best day and yesterday */
  orders?: {
    today: number;
    best: { day: string; orders: number };
    yesterday: { day: string; orders: number };
  };
}) {
  return (
    <div
      className={`card kh-c ${orders ? 'hl-b' : ''}`}
      title={tip}
      data-badge={orders ? `${orders.today} today` : undefined}
    >
      <div className="kh-hl">
        <span className="kh-ic" style={{ '--k': color } as CSSProperties}>
          <Icon name={icon} />
        </span>
        {label}
      </div>
      {extra ? (
        <div className="kh-rw">
          <div>
            <div className="kh-v num">{value}</div>
            <div className="kh-dl">
              {delta}
              <span className="kd-vs">{vs}</span>
            </div>
          </div>
          {extra}
        </div>
      ) : (
        <>
          <div className="kh-v num">{value}</div>
          <div className="kh-dl">
            {delta}
            <span className="kd-vs">{vs}</span>
          </div>
          <div className="kh-mb">{line}</div>
        </>
      )}
      {orders ? (
        <div className="kh-os">
          <div>
            <small>Best day</small>
            <b className="num">{orders.best.orders}</b>
            <span>{DAY(orders.best.day)}</span>
          </div>
          <div>
            <small>Yesterday</small>
            <b className="num">{orders.yesterday.orders}</b>
            <span>{DAY(orders.yesterday.day)}</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Rank badge next to the greeting (demo rankBadge, style "i"). */
function RankBadge({ race, meId }: { race: DashboardRacer[]; meId: string }) {
  const k = race.findIndex((r) => r.id === meId);
  if (k < 0) {
    const lead = race[0];
    return lead?.ready ? (
      <span className="rk-b lead-only">
        🥇 {lead.name} is leading this month · {lead.ready} Ready
      </span>
    ) : null;
  }
  const me = race[k]!;
  const up = race[k - 1];
  const dn = race[k + 1];
  const need = up ? up.ready - me.ready + 1 : me.ready - (dn ? dn.ready : 0);
  return (
    <span className={`rb rb-i ${k ? '' : 'top'}`}>
      <span className="rb-lad">
        {race
          .map((t, j) => ({ t, j }))
          .reverse()
          .map(({ t, j }) => (
            <i
              key={t.id}
              className={j === k ? 'me' : j > k ? 'behind' : 'ahead'}
              title={`#${j + 1} ${t.name} · ${t.ready} Ready`}
            >
              {j === k ? j + 1 : j === 0 ? '★' : ''}
            </i>
          ))}
      </span>
      <span className="rb-txt">
        {k ? (
          <>
            <b>{need} more</b> Ready to reach #{k}
          </>
        ) : (
          <>
            🏆 <b>Leading</b> · {need} ahead{dn ? ` of ${dn.name}` : ''}
          </>
        )}
      </span>
    </span>
  );
}

/** Dashboard (client's final demo, pageDashboard with the hero KPI layout). */
export function DashboardView({
  d,
  meId,
  greeting,
  dateLine,
  canOrders,
}: {
  d: DashboardOverview;
  meId: string;
  greeting: string;
  dateLine: string;
  canOrders: boolean;
}) {
  const router = useRouter();
  const [topPage, setTopPage] = useState(0);
  const [srcPage, setSrcPage] = useState(0);
  const [from, setFrom] = useState(d.range.from);
  const [to, setTo] = useState(d.range.to);
  const R = d.range;
  const k = d.kpis;
  const rl =
    R.preset === 'custom'
      ? `${DAY(R.from)} – ${DAY(R.to)}`
      : DASHBOARD_PRESET_LABELS[R.preset].toLowerCase();
  const vs = VS[R.preset];
  const go = (preset: DashboardPreset, f?: string, t?: string) =>
    router.push(
      preset === 'custom' ? `/admin?preset=custom&from=${f}&to=${t}` : `/admin?preset=${preset}`,
    );

  // hero numbers
  const days = d.days;
  const best = days.reduce(
    (a, r) => (r.sales > a.sales ? r : a),
    days[0] ?? { day: R.to, sales: 0 },
  );
  const avgDay = days.length ? Math.round(days.reduce((n, r) => n + r.sales, 0) / days.length) : 0;
  const bestO = days.reduce(
    (a, r) => (r.orders > a.orders ? r : a),
    days[0] ?? { day: R.to, orders: 0 },
  );
  const hsv = days.map((r) => r.sales);
  const hmx = Math.max(1, ...hsv);
  const hpts = hsv.map(
    (v, i) =>
      [hsv.length > 1 ? 4 + (i * 292) / (hsv.length - 1) : 150, 6 + (1 - v / hmx) * 52] as [
        number,
        number,
      ],
  );
  const lastPt = hpts[hpts.length - 1];

  // chart: daily, or weekly past 62 days
  let chart = days.map((r) => ({ label: DAY(r.day), sales: r.sales, profit: r.profit }));
  if (chart.length > 62) {
    const wk: typeof chart = [];
    for (let i = 0; i < chart.length; i += 7) {
      const g = chart.slice(i, i + 7);
      wk.push({
        label: g[0]!.label,
        sales: g.reduce((n, x) => n + x.sales, 0),
        profit: g.reduce((n, x) => n + x.profit, 0),
      });
    }
    chart = wk;
  }
  const series = [
    { name: 'Sales', vals: chart.map((r) => r.sales), color: 'var(--brand)' },
    { name: 'Net profit', vals: chart.map((r) => r.profit), color: 'var(--brand)', dash: true },
  ];

  // orders by hour
  const hl = (h: number) => {
    const x = h % 24;
    return x === 0 ? '12am' : x < 12 ? `${x}am` : x === 12 ? '12pm' : `${x - 12}pm`;
  };
  const hsum = d.hours.reduce((a, b) => a + b, 0);
  const win = d.hours.map((_, h) => d.hours[h]! + d.hours[(h + 1) % 24]!);
  const peakN = Math.max(...win);
  const peak = win.indexOf(peakN);

  const openTotal = d.flow.open.reduce((n, x) => n + x.count, 0);
  const openValue = d.flow.open.reduce((n, x) => n + x.value, 0);
  const os = {
    today: d.today.orders,
    best: bestO,
    yesterday: d.yesterday,
  };

  const zoneTotal = d.zones.inside + d.zones.outside;
  const dmax = Math.max(1, ...d.zones.districts.map((x) => x.count));
  const stot = Math.max(
    1,
    d.sources.reduce((n, x) => n + x.count, 0),
  );
  const vmax = Math.max(1, ...d.topProducts.map((x) => x.value));
  const rmax = Math.max(1, ...d.race.rows.map((r) => r.ready));
  const star = d.topPerformer.rows[0];
  const PER = 5;
  const PER_S = 8;

  return (
    <div className="dash">
      <MissingCostNotice n={d.missingCost} />
      <div className="dash-top">
        <div>
          <h2 className="dash-h">
            {greeting}
            <RankBadge race={d.race.rows} meId={meId} />
          </h2>
          <div className="small muted">
            {dateLine} ·{' '}
            <b style={{ color: 'var(--ink)' }}>
              {d.today.orders} {d.today.orders === 1 ? 'order' : 'orders'} today
            </b>{' '}
            worth {tk(d.today.value)}
          </div>
        </div>
        <div className="dash-range">
          <select
            className="inp"
            aria-label="Date range"
            value={R.preset}
            onChange={(e) => {
              const p = e.target.value as DashboardPreset;
              if (p === 'custom') go('custom', from, to);
              else go(p);
            }}
          >
            {DASHBOARD_PRESETS.map((p) => (
              <option key={p} value={p}>
                {DASHBOARD_PRESET_LABELS[p]}
              </option>
            ))}
          </select>
          {R.preset === 'custom' ? (
            <>
              <input
                className="inp"
                type="date"
                aria-label="From"
                value={from}
                max={R.today}
                onChange={(e) => {
                  setFrom(e.target.value);
                  if (e.target.value) go('custom', e.target.value, to);
                }}
              />
              <span className="muted small">to</span>
              <input
                className="inp"
                type="date"
                aria-label="To"
                value={to}
                max={R.today}
                onChange={(e) => {
                  setTo(e.target.value);
                  if (e.target.value) go('custom', from, e.target.value);
                }}
              />
            </>
          ) : null}
        </div>
      </div>

      <div className="kh">
        <div className="card kh-hero red" title="Value of delivered orders">
          <div className="kh-hl">
            <span className="kh-ic" style={{ '--k': 'var(--ok)' } as CSSProperties}>
              <Icon name="cash" />
            </span>
            Sales<span className="kh-rl">{rl}</span>
          </div>
          <div className="kh-big num">{tk(k.sales.now ?? 0)}</div>
          <div className="kh-dl">
            <Delta d={k.sales} />
            <span className="kd-vs">{vs}</span>
            <span className="kh-sep"></span>
            <span className="kd-vs" title="All sales since the shop started">
              Lifetime sales <b className="num">{tk(d.lifetimeSales)}</b>
            </span>
          </div>
          <div className="kh-trend">
            {hsv.length > 1 && lastPt ? (
              <>
                <svg viewBox="0 0 300 64" preserveAspectRatio="none" aria-hidden="true">
                  <path
                    d={smoothPath(hpts, 3, 61)}
                    fill="none"
                    stroke="var(--brand)"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
                <span
                  className="kh-end"
                  style={{ left: `${lastPt[0] / 3}%`, top: `${(lastPt[1] / 64) * 100}%` }}
                ></span>
              </>
            ) : null}
          </div>
          <div className="kh-stats">
            <div>
              <small>Best day</small>
              <b className="num">{tk(best.sales)}</b>
              <span>{DAY(best.day)}</span>
            </div>
            <div>
              <small>Daily average</small>
              <b className="num">{tk(avgDay)}</b>
              <span>per day</span>
            </div>
            <div>
              <small>Yesterday</small>
              <b className="num">{tk(d.yesterday.sales)}</b>
              <span>{DAY(d.yesterday.day)}</span>
            </div>
          </div>
        </div>
        <Small
          vs={vs}
          orders={os}
          label="Orders"
          icon="bag"
          color="var(--info)"
          value={(k.orders.now ?? 0).toLocaleString('en-IN')}
          delta={<Delta d={k.orders} />}
          line={<MiniLine vals={days.map((r) => r.orders)} />}
          tip="All orders placed in this period"
        />
        <Small
          vs={vs}
          label="Net profit"
          icon="pulse"
          color={(k.profit.now ?? 0) >= 0 ? 'var(--ok)' : 'var(--bad)'}
          value={tk(k.profit.now ?? 0)}
          delta={<Delta d={k.profit} />}
          line={<MiniLine vals={days.map((r) => r.profit)} />}
          tip="After product cost, courier, returns, ads and expenses"
        />
        <Small
          vs={vs}
          label="Avg. order value"
          icon="tag"
          color="var(--violet)"
          value={tk(k.aov.now ?? 0)}
          delta={<Delta d={k.aov} />}
          line={<MiniLine vals={days.map((r) => (r.delivered ? r.sales / r.delivered : 0))} avg />}
          tip="Sales ÷ delivered orders"
        />
        <Small
          vs={vs}
          label="Confirm rate"
          icon="phone"
          color="var(--warn)"
          value={k.confirmRate.now === null ? '—' : `${k.confirmRate.now}%`}
          delta={<Delta d={k.confirmRate} points />}
          extra={<Ring pct={k.confirmRate.now} color="var(--warn)" />}
          tip="Confirmed ÷ orders that were confirmed, cancelled or fake"
        />
        <Small
          vs={vs}
          label="Delivery success"
          icon="truck"
          color="var(--info)"
          value={k.success.now === null ? '—' : `${k.success.now}%`}
          delta={<Delta d={k.success} points />}
          extra={<Ring pct={k.success.now} color="var(--info)" />}
          tip="Delivered ÷ (delivered + returned)"
        />
        <Small
          vs={vs}
          label="Profit margin"
          icon="pulse"
          color="var(--violet)"
          value={k.margin.now === null ? '—' : `${k.margin.now}%`}
          delta={<Delta d={k.margin} points />}
          extra={<Ring pct={k.margin.now} color="var(--violet)" />}
          tip="Net profit ÷ sales"
        />
      </div>

      <div className="card dc">
        <div className="dc-h">
          <h3>Order flow</h3>
          <span className="small muted">
            {openTotal} open orders · {tk(openValue)}
          </span>
        </div>
        <div className="trk">
          <div className="trk-g" style={{ flex: 5 }}>
            {d.flow.open.map((x) => (
              <Stage key={x.key} x={x} sub={tk(x.value)} canOrders={canOrders} />
            ))}
          </div>
          <span className="trk-sep"></span>
          <div className="trk-g" style={{ flex: 3 }}>
            {d.flow.stopped.map((x) => (
              <Stage key={x.key} x={x} sub={rl} sm canOrders={canOrders} />
            ))}
          </div>
          <span className="trk-sep"></span>
          <div className="trk-g" style={{ flex: 1.1 }}>
            <Link
              href="/admin/orders/incomplete"
              className="tst sm"
              style={{ '--k': 'var(--ok)' } as CSSProperties}
              title={`${d.flow.incomplete.total} incomplete checkouts, ${d.flow.incomplete.recovered} turned into orders`}
            >
              <span className="tc" style={{ fontSize: 13 }}>
                {d.flow.incomplete.recovered}/{d.flow.incomplete.total}
              </span>
              <b>Recovered</b>
              <small>
                {d.flow.incomplete.total
                  ? Math.round((d.flow.incomplete.recovered / d.flow.incomplete.total) * 100)
                  : 0}
                % of incomplete
              </small>
            </Link>
          </div>
        </div>
      </div>

      <div className="dgrid2">
        <div className="card dc">
          <div className="dc-h">
            <h3>Daily sales</h3>
            <div className="row" style={{ gap: 14 }}>
              <LineLegend series={series} />
              <span className="small muted">
                {rl}
                {chart.length < days.length ? ' · by week' : ''}
              </span>
            </div>
          </div>
          <LineChart
            labels={chart.map((r) => r.label)}
            series={series}
            W={720}
            H={250}
            fmt={tk}
            label="Daily sales and net profit"
          />
        </div>
        <div className="card dc">
          <div className="dc-h">
            <h3>Orders by hour</h3>
            <span className="small muted">24 hours · {rl}</span>
          </div>
          <LineChart
            labels={d.hours.map((_, h) => hl(h))}
            tips={d.hours.map((_, h) => `${hl(h)} – ${hl(h + 1)}`)}
            series={[{ name: 'Orders', vals: d.hours, color: 'var(--brand)' }]}
            W={380}
            H={190}
            fmt={(v) => `${v} orders`}
            every={4}
            label="Orders by hour of the day"
          />
          <div className="hr-note">
            <Icon name="hist" />
            <span>
              {hsum ? (
                <>
                  Busiest from{' '}
                  <b>
                    {hl(peak)} to {hl(peak + 2)}
                  </b>{' '}
                  · {Math.round((peakN / hsum) * 100)}% of orders. Keep someone on calls and run ads
                  before this time.
                </>
              ) : (
                'No orders yet in this period.'
              )}
            </span>
          </div>
        </div>
      </div>

      <div className="dgrid3">
        <div className={`card dc ${d.lowStock.length ? 'stock-alert' : ''}`}>
          <div className="dc-h">
            <h3 className="row" style={{ gap: 8 }}>
              {d.lowStock.length ? <span className="live-dot" aria-hidden="true"></span> : null}
              Low stock alert
            </h3>
            <Link className="btn sm ghost" href="/admin/products">
              Products
            </Link>
          </div>
          <div className="small muted" style={{ marginTop: -4 }}>
            {d.lowStock.length
              ? `${d.lowStock.length} product${d.lowStock.length > 1 ? 's are' : ' is'} at or below ${d.lowStockLevel} left`
              : `Every product has more than ${d.lowStockLevel} left`}
          </div>
          <div className="clist">
            {d.lowStock.length ? (
              d.lowStock.map((p) => (
                <div className="prow" key={p.id}>
                  <div className="thumb" style={{ width: 32, height: 32, overflow: 'hidden' }}>
                    {p.image ? <img className="pi-photo" src={p.image} alt="" /> : null}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="small ell" style={{ fontWeight: 600 }}>
                      {p.name}
                    </div>
                    <div className="small muted">
                      {p.stock <= 0 ? 'no stock left' : `${p.stock} left`}
                    </div>
                  </div>
                  <span
                    className={`pill ${p.stock <= 0 ? 't-cancelled' : 't-hold'}`}
                    style={{ fontSize: 11.5 }}
                  >
                    {p.stock <= 0 ? (
                      <>
                        <span className="live-dot sm"></span>Out
                      </>
                    ) : (
                      <>
                        <span className="dot"></span>
                        {p.stock} left
                      </>
                    )}
                  </span>
                </div>
              ))
            ) : (
              <div className="empty">
                <Icon name="check" /> All good
              </div>
            )}
          </div>
        </div>

        <div className="card dc star-card">
          <div className="dc-h">
            <h3>Top performer</h3>
            <span className="small muted">{d.topPerformer.label}</span>
          </div>
          {star ? (
            <>
              <div className="star">
                <div className="star-av">
                  <span className="star-ring">
                    <Avatar name={star.name} src={star.avatar} size={84} />
                  </span>
                  <span className="star-medal">🏆</span>
                </div>
                <b className="star-name">{star.name}</b>
                <span className="small muted">#1 · {d.topPerformer.label}</span>
              </div>
              <div className="star-stats">
                <div className="main">
                  <b className="num">{star.ready}</b>
                  <span>Ready</span>
                </div>
                <div>
                  <b className="num">{star.confirmed}</b>
                  <span>Confirmed</span>
                </div>
                <div>
                  <b className="num">{star.cancelled}</b>
                  <span>Cancelled</span>
                </div>
                <div>
                  <b className="num">{star.cancelRate}%</b>
                  <span>Cancel rate</span>
                </div>
              </div>
              <div className="star-rest">
                {d.topPerformer.rows.slice(1, 3).map((t, i) => (
                  <div className="row" style={{ gap: 8 }} key={t.id}>
                    <span className="star-pos">{i + 2}</span>
                    <Avatar name={t.name} src={t.avatar} size={26} />
                    <b className="small" style={{ flex: 1 }}>
                      {t.name}
                    </b>
                    <span className="small muted">
                      <b className="num" style={{ color: 'var(--ink)' }}>
                        {t.ready}
                      </b>{' '}
                      ready · {t.cancelRate}% cancel
                    </span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="empty">No team results yet.</div>
          )}
        </div>

        <div className="card dc">
          <div className="dc-h">
            <h3>This month&apos;s race</h3>
            <span className="race-left">
              {d.race.daysLeft} day{d.race.daysLeft === 1 ? '' : 's'} left
            </span>
          </div>
          <div className="race">
            {d.race.rows.length ? (
              d.race.rows.map((t, i) => {
                const prev = d.race.rows[i - 1];
                const mv = t.prevRank === null ? 0 : t.prevRank - (i + 1);
                return (
                  <div
                    className={`rc ${i === 0 ? 'lead' : ''}`}
                    key={t.id}
                    title={`${t.name}: ${t.ready} ready · ${t.cancelled} cancelled · ${t.fake} fake`}
                  >
                    <span className="rc-pos">{['🥇', '🥈', '🥉'][i] ?? i + 1}</span>
                    <Avatar name={t.name} src={t.avatar} size={36} />
                    <div className="rc-m">
                      <div className="row" style={{ justifyContent: 'space-between', gap: 6 }}>
                        <b className="small">
                          {t.name}
                          {mv > 0 ? <span className="mv up"> ▲{mv}</span> : null}
                          {mv < 0 ? <span className="mv down"> ▼{-mv}</span> : null}
                        </b>
                        <span className={`rc-cx ${t.cancelRate >= 15 ? 'bad' : ''}`}>
                          {t.cancelRate}% cancel
                        </span>
                      </div>
                      <span className="rc-bar">
                        <i style={{ width: `${Math.max(3, (t.ready / rmax) * 100)}%` }}></i>
                      </span>
                      <div className="small muted">
                        {i === 0
                          ? d.race.rows[1]
                            ? `${t.ready - d.race.rows[1].ready} ready ahead of ${d.race.rows[1].name}`
                            : 'In the lead'
                          : `${prev!.ready - t.ready + 1} more ready to pass ${prev!.name}`}
                      </div>
                    </div>
                    <div className="rc-num">
                      <b className="num">{t.ready}</b>
                      <span>Ready</span>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="empty">No team activity this month yet.</div>
            )}
          </div>
          <div className="race-rule">
            Ranked by how many orders each person made <b>Ready</b> this month. ▲▼ shows change
            since yesterday.
          </div>
        </div>
      </div>

      <div className="dgrid3 last">
        <div className="card dc">
          <div className="dc-h">
            <h3>Top products</h3>
            <span className="small muted">{rl}</span>
          </div>
          <div className="clist">
            {d.topProducts.length ? (
              d.topProducts.slice(topPage * PER, topPage * PER + PER).map((x, i0) => (
                <div
                  className="prow"
                  key={x.productId}
                  title={`${x.name}: ${x.quantity} units · ${tk(x.value)}`}
                >
                  <span className="rank num">{topPage * PER + i0 + 1}</span>
                  <div className="thumb" style={{ width: 32, height: 32, overflow: 'hidden' }}>
                    {x.image ? <img className="pi-photo" src={x.image} alt="" /> : null}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="small ell" style={{ fontWeight: 600 }}>
                      {x.name}
                    </div>
                    <span className="pipe-b" style={{ display: 'block', marginTop: 4 }}>
                      <i style={{ width: `${(x.value / vmax) * 100}%` }}></i>
                    </span>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <b className="num small">{tk(x.value)}</b>
                    <div className="small muted num">{x.quantity} units</div>
                  </div>
                </div>
              ))
            ) : (
              <div className="empty">No sales in this period.</div>
            )}
          </div>
          <Pager n={d.topProducts.length} per={PER} page={topPage} setPage={setTopPage} />
        </div>

        <div className="card dc">
          <div className="dc-h">
            <h3>Inside vs outside Dhaka</h3>
            <span className="small muted">{zoneTotal} orders</span>
          </div>
          <div className="io-bar">
            <i style={{ flex: d.zones.inside || 0.001 }}></i>
            <i style={{ flex: d.zones.outside || 0.001 }}></i>
          </div>
          <div className="io-leg">
            <span>
              <i className="io-in"></i>Inside <b className="num">{d.zones.inside}</b> ·{' '}
              {zoneTotal ? Math.round((d.zones.inside / zoneTotal) * 100) : 0}%
            </span>
            <span>
              <i className="io-out"></i>Outside <b className="num">{d.zones.outside}</b> ·{' '}
              {zoneTotal ? Math.round((d.zones.outside / zoneTotal) * 100) : 0}%
            </span>
          </div>
          <div className="clist">
            {d.zones.districts.length ? (
              d.zones.districts.map((x) => (
                <div
                  className="crow"
                  style={{ gridTemplateColumns: '110px 1fr 30px' }}
                  key={x.name}
                  title={`${x.name}: ${x.count} orders`}
                >
                  <span className="small" style={{ fontWeight: 600 }}>
                    {x.name}
                  </span>
                  <span className="pipe-b">
                    <i style={{ width: `${(x.count / dmax) * 100}%` }}></i>
                  </span>
                  <b className="num small" style={{ textAlign: 'right' }}>
                    {x.count}
                  </b>
                </div>
              ))
            ) : (
              <div className="empty">No orders in this period.</div>
            )}
          </div>
        </div>

        <div className="card dc">
          <div className="dc-h">
            <h3>Where orders come from</h3>
            <span className="small muted">{zoneTotal} orders</span>
          </div>
          <div className="clist">
            {d.sources.length ? (
              d.sources.slice(srcPage * PER_S, srcPage * PER_S + PER_S).map((x) => {
                const [ic, c] = SOURCE_ICON[x.source] ?? ['globe', '#5E6470'];
                return (
                  <div
                    className="crow srow"
                    key={x.source}
                    title={`${x.source}: ${x.count} orders`}
                  >
                    <span className="sr-l" style={{ '--sc': c } as CSSProperties}>
                      <span className="sr-i">
                        <Icon name={ic} />
                      </span>
                      {x.source}
                    </span>
                    <span className="pipe-b">
                      <i style={{ width: `${(x.count / stot) * 100}%` }}></i>
                    </span>
                    <b className="num">{Math.round((x.count / stot) * 100)}%</b>
                    <span className="small muted num">{x.count}</span>
                  </div>
                );
              })
            ) : (
              <div className="empty">No orders in this period.</div>
            )}
          </div>
          <Pager n={d.sources.length} per={PER_S} page={srcPage} setPage={setSrcPage} />
        </div>
      </div>
    </div>
  );
}
