'use client';

import { type CashFlowPage, type MoneyAccount, type ProfitDay } from '@ehans/shared';
import Link from 'next/link';
import { Icon } from '../demo-icon';
import { Kpi } from '../panel/ops-pages';
import { tk } from '../panel/panel-ui';

const sum = (rows: ProfitDay[], k: keyof Omit<ProfitDay, 'day'>) =>
  rows.reduce((n, r) => n + r[k], 0);
const dayLabel = (day: string, last: boolean) =>
  last
    ? 'Today'
    : new Date(`${day}T00:00:00+06:00`).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        timeZone: 'Asia/Dhaka',
      });

/** Account colours (demo ACCOUNTS: Cash, bKash, Nagad, Bank). */
export function accountColour(a: Pick<MoneyAccount, 'kind' | 'name'>): string {
  if (a.kind === 'cash') return '#0F8A57';
  if (a.kind === 'bank') return '#1C6FD1';
  return /nagad/i.test(a.name) ? '#F26A21' : '#E2136E';
}

/** Daily sales and net profit (demo profitChart). */
function ProfitChart({ rows }: { rows: ProfitDay[] }) {
  const W = 640;
  const H = 240;
  const padL = 50;
  const padB = 26;
  const padT = 14;
  const max = Math.max(1, ...rows.map((r) => r.revenue));
  const min = Math.min(0, ...rows.map((r) => r.profit));
  const y = (v: number) => padT + ((max - v) / (max - min)) * (H - padT - padB);
  const bw = (W - padL - 8) / rows.length;
  const step = rows.length > 10 ? 5 : 1;
  const nice = (v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v));
  const ticks = [...new Set([min, 0, Math.round(max / 2), max])];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Daily sales and profit">
      {ticks.map((t) => (
        <g key={t}>
          <line
            x1={padL}
            x2={W - 4}
            y1={y(t)}
            y2={y(t)}
            stroke="var(--line)"
            strokeDasharray={t ? '3 4' : undefined}
          />
          <text x={padL - 8} y={y(t) + 4} textAnchor="end" fontSize={11} fill="var(--muted)">
            {t < 0 ? `−${nice(-t)}` : nice(t)}
          </text>
        </g>
      ))}
      {rows.map((r, i) => {
        const x = padL + i * bw;
        const w = Math.max(3, bw * 0.7);
        const cx = x + (bw - w) / 2;
        const pw = Math.max(2, w * 0.5);
        const last = i === rows.length - 1;
        const label = dayLabel(r.day, last);
        return (
          <g key={r.day}>
            <rect
              x={cx}
              y={y(r.revenue)}
              width={w}
              height={y(0) - y(r.revenue)}
              rx={Math.min(4, w / 3)}
              fill="color-mix(in srgb,var(--info) 30%,var(--surface))"
            >
              <title>
                {label}: sales {tk(r.revenue)}, profit {tk(r.profit)}
              </title>
            </rect>
            <rect
              x={cx + (w - pw) / 2}
              y={r.profit >= 0 ? y(r.profit) : y(0)}
              width={pw}
              height={Math.abs(y(r.profit) - y(0))}
              rx={2}
              fill={r.profit >= 0 ? 'var(--ok)' : 'var(--bad)'}
            >
              <title>
                {label}: profit {tk(r.profit)}
              </title>
            </rect>
            {i % step === 0 || last ? (
              <text
                x={x + bw / 2}
                y={H - 8}
                textAnchor="middle"
                fontSize={11}
                fill="var(--muted)"
                fontWeight={last ? 700 : 500}
              >
                {label}
              </text>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

/** Accounts → Profit & cash flow (demo pageProfit), from real orders and Accounts entries. */
export function ProfitCashFlow({ d }: { d: CashFlowPage }) {
  const rows = d.rows;
  const T = {
    rev: sum(rows, 'revenue'),
    cogs: sum(rows, 'productCost'),
    courier: sum(rows, 'courier'),
    ret: sum(rows, 'returnLoss'),
    ads: sum(rows, 'ads'),
    exp: sum(rows, 'expenses'),
    profit: sum(rows, 'profit'),
    delivered: sum(rows, 'delivered'),
    returned: sum(rows, 'returned'),
  };
  const gross = T.rev - T.cogs - T.courier - T.ret;
  const margin = T.rev ? Math.round((T.profit / T.rev) * 100) : 0;
  const roas = T.ads ? (T.rev / T.ads).toFixed(1) : '—';
  const perOrder = T.delivered ? Math.round(T.profit / T.delivered) : 0;
  const cpa = T.delivered ? Math.round(T.ads / T.delivered) : 0;
  const wf: [string, number, string][] = [
    ['Sales', T.rev, 'var(--info)'],
    ['Product cost', -T.cogs, 'var(--slate)'],
    ['Courier & COD charge', -T.courier, 'var(--violet)'],
    ['Return loss', -T.ret, 'var(--bad)'],
    ['Ads & marketing', -T.ads, 'var(--warn)'],
    ['Other expenses', -T.exp, 'color-mix(in srgb,var(--slate) 70%,var(--surface))'],
    ['Net profit', T.profit, T.profit >= 0 ? 'var(--ok)' : 'var(--bad)'],
  ];
  const balances = d.accounts.reduce((n, a) => n + a.balance, 0);
  const totalAssets = balances + d.inTransit + d.payoutPending + d.stockValue;
  const cin = d.cashIn.reduce((n, c) => n + c.amount, 0);
  const cout = d.cashOut.reduce((n, c) => n + c.amount, 0);
  const products = d.products
    .map((p) => {
      const unit = p.cost === null ? null : p.price - p.cost;
      return {
        ...p,
        unit,
        m: unit === null || !p.price ? null : Math.round((unit / p.price) * 100),
      };
    })
    .sort((a, b) => (b.m ?? -999) - (a.m ?? -999));
  const range = d.days === 1 ? 'today' : `last ${d.days} days`;

  return (
    <>
      {d.missingCost ? (
        <div
          className="cust-hint"
          style={{ background: 'var(--warn-soft)', color: 'var(--warn)', marginBottom: 14 }}
        >
          <Icon name="alert" />
          <span>
            {d.missingCost} sold {d.missingCost === 1 ? 'line has' : 'lines have'} no product cost,
            so profit counts {d.missingCost === 1 ? 'it' : 'them'} at ৳0 cost. Set{' '}
            <b>Cost per item</b> on the product.
          </span>
        </div>
      ) : null}
      <div
        className="row wrap"
        style={{ justifyContent: 'space-between', marginBottom: 14, gap: 10 }}
      >
        <div className="seg">
          {(
            [
              [1, 'Today'],
              [7, 'Last 7 days'],
              [30, 'Last 30 days'],
            ] as const
          ).map(([v, l]) => (
            <Link
              key={v}
              href={`/admin/accounts/profit-loss?days=${v}`}
              className={d.days === v ? 'on' : ''}
            >
              {l}
            </Link>
          ))}
        </div>
        <div className="row">
          <Link className="btn" href="/admin/accounts/transactions">
            <Icon name="plus" />
            Add income / expense
          </Link>
          <Link className="btn" href="/admin/accounts/calculator">
            <Icon name="cash" />
            Profit calculator
          </Link>
        </div>
      </div>
      <div className="kpis">
        <Kpi
          label="Sales (delivered)"
          icon="cash"
          value={tk(T.rev)}
          hint={`${T.delivered} delivered · ${T.returned} returned`}
          color="var(--info)"
        />
        <Kpi
          label="Gross profit"
          icon="box"
          value={tk(gross)}
          hint="After product, courier & returns"
          color="var(--violet)"
        />
        <Kpi
          label="Ad spend"
          icon="globe"
          value={tk(T.ads)}
          hint={`ROAS ${roas}× · ${tk(cpa)} per order`}
          color="var(--warn)"
        />
        <Kpi
          label="Other expenses"
          icon="note"
          value={tk(T.exp)}
          hint="Salary, rent, packaging, bills"
          color="var(--slate)"
        />
        <Kpi
          label="Net profit"
          icon="check"
          value={tk(T.profit)}
          hint={`${tk(perOrder)} per delivered order`}
          color={T.profit >= 0 ? 'var(--ok)' : 'var(--bad)'}
        />
        <Kpi
          label="Profit margin"
          icon="hist"
          value={`${margin}%`}
          hint="Net profit ÷ sales"
          color="var(--brand)"
        />
      </div>
      <div className="dgrid">
        <div className="card chart-card">
          <div
            className="row"
            style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}
          >
            <h2 className="section-title">Daily sales and net profit</h2>
            <div className="legend">
              <span>
                <i style={{ background: 'color-mix(in srgb,var(--info) 35%,var(--surface))' }}></i>
                Sales
              </span>
              <span>
                <i style={{ background: 'var(--ok)' }}></i>Profit
              </span>
              <span>
                <i style={{ background: 'var(--bad)' }}></i>Loss
              </span>
            </div>
          </div>
          <ProfitChart rows={rows} />
        </div>
        <div className="card chart-card">
          <h2 className="section-title">Where the money went</h2>
          <div className="wf">
            {wf.map(([l, v, c]) => (
              <div key={l} className={l === 'Net profit' ? 'wf-row wf-total' : 'wf-row'}>
                <span>{l}</span>
                <div className="bar wf-bar">
                  <i
                    style={{
                      width: `${T.rev ? Math.min(100, (Math.abs(v) / T.rev) * 100) : 0}%`,
                      background: c,
                    }}
                  ></i>
                </div>
                <b className="num" style={{ color: v < 0 ? 'var(--muted)' : 'var(--ink)' }}>
                  {v < 0 ? '−' : ''}
                  {tk(Math.abs(v))}
                </b>
              </div>
            ))}
          </div>
          <p className="small muted" style={{ margin: '10px 0 0' }}>
            Courier charge is the one the courier booked (else the delivery fee), plus a 1% COD
            charge. A return costs the delivery charge plus half again for the return trip.
          </p>
        </div>
      </div>
      <div className="dgrid">
        <div className="card chart-card">
          <h2 className="section-title">Cash position now</h2>
          <div className="acc-grid">
            {d.accounts.map((a) => (
              <div key={a.id} className="acc" style={{ ['--k' as string]: accountColour(a) }}>
                <span className="small muted">{a.name}</span>
                <b className="num">{tk(a.balance)}</b>
              </div>
            ))}
            <div className="acc" style={{ ['--k' as string]: 'var(--violet)' }}>
              <span className="small muted">With couriers (in transit)</span>
              <b className="num">{tk(d.inTransit)}</b>
            </div>
            <div className="acc" style={{ ['--k' as string]: 'var(--warn)' }}>
              <span className="small muted">Delivered, payout pending</span>
              <b className="num">{tk(d.payoutPending)}</b>
            </div>
            <div className="acc" style={{ ['--k' as string]: 'var(--slate)' }}>
              <span className="small muted">Stock value (at cost)</span>
              <b className="num">{tk(d.stockValue)}</b>
            </div>
          </div>
          <div
            className="row"
            style={{
              justifyContent: 'space-between',
              marginTop: 12,
              paddingTop: 12,
              borderTop: '1px dashed var(--line-2)',
            }}
          >
            <b>Total business value</b>
            <b className="amt num">{tk(totalAssets)}</b>
          </div>
        </div>
        <div className="card chart-card">
          <h2 className="section-title">Cash flow · {range}</h2>
          <div className="grid2" style={{ marginTop: 10 }}>
            {(
              [
                ['Cash in', cin, d.cashIn, 'var(--ok)', '+'],
                ['Cash out', cout, d.cashOut, 'var(--bad)', '−'],
              ] as const
            ).map(([title, total, list, colour, sign]) => (
              <div key={title}>
                <div className="small muted">{title}</div>
                <div className="amt num" style={{ color: colour }}>
                  {sign}
                  {tk(total)}
                </div>
                {list.map((c) => (
                  <div
                    key={c.label}
                    className="row small"
                    style={{
                      justifyContent: 'space-between',
                      padding: '5px 0',
                      borderBottom: '1px solid var(--line)',
                    }}
                  >
                    <span>{c.label}</span>
                    <b className="num">{tk(c.amount)}</b>
                  </div>
                ))}
              </div>
            ))}
          </div>
          <div className="row" style={{ justifyContent: 'space-between', marginTop: 12 }}>
            <b>Net cash flow</b>
            <b className="amt num" style={{ color: cin - cout >= 0 ? 'var(--ok)' : 'var(--bad)' }}>
              {tk(cin - cout)}
            </b>
          </div>
          <p className="small muted" style={{ margin: '6px 0 0' }}>
            Stock purchases are cash out but not an expense in profit; product cost counts when the
            item sells.
          </p>
        </div>
      </div>
      <div className="card">
        <div className="m-head">
          <h3 className="grow" style={{ fontSize: 17 }}>
            Profit per product
          </h3>
        </div>
        <div className="tbl-wrap">
          <table className="simple" style={{ minWidth: 760 }}>
            <thead>
              <tr>
                <th>Product</th>
                <th>Sell price</th>
                <th>Buy price</th>
                <th>Profit / unit</th>
                <th>Margin</th>
                <th>Units sold · {range}</th>
                <th>Profit from them</th>
              </tr>
            </thead>
            <tbody>
              {products.length ? (
                products.map((x) => (
                  <tr key={x.id}>
                    <td>
                      <div className="row">
                        <div className="thumb">{x.image ? <img src={x.image} alt="" /> : null}</div>
                        <b>{x.name}</b>
                      </div>
                    </td>
                    <td className="num">{tk(x.price)}</td>
                    <td className="num muted">{x.cost === null ? 'Not set' : tk(x.cost)}</td>
                    <td className="num">
                      <b>{x.unit === null ? '—' : tk(x.unit)}</b>
                    </td>
                    <td>
                      {x.m === null ? (
                        <span className="small muted">—</span>
                      ) : (
                        <div className="row">
                          <div className="bar" style={{ flex: 1, minWidth: 70 }}>
                            <i
                              style={{
                                width: `${Math.max(0, x.m)}%`,
                                background:
                                  x.m >= 55
                                    ? 'var(--ok)'
                                    : x.m >= 40
                                      ? 'var(--warn)'
                                      : 'var(--bad)',
                              }}
                            ></i>
                          </div>
                          <span className="num small">{x.m}%</span>
                        </div>
                      )}
                    </td>
                    <td className="num">{x.units}</td>
                    <td className="num">
                      <b>{x.unit === null ? '—' : tk(x.units * x.unit)}</b>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7}>
                    <div className="empty">No products yet.</div>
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
