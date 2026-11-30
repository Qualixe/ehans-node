'use client';

import type { ProductEconomics } from '@ehans/shared';
import { useState } from 'react';
import { Icon } from '../demo-icon';
import { tk } from '../panel/panel-ui';

interface Inputs {
  buy: string;
  sell: string;
  delCharge: string;
  courier: string;
  codPct: string;
  pack: string;
  ad: string;
  retRate: string;
  orders: string;
}

/** Finance → Profit calculator (demo pageCalc / renderCalc): what-if, nothing is saved. */
export function ProfitCalculator({
  products,
  deliveryCharge,
}: {
  products: ProductEconomics[];
  deliveryCharge: number;
}) {
  const first = products.find((p) => p.cost !== null) ?? products[0];
  const [pid, setPid] = useState(first?.id ?? '');
  const [C, setC] = useState<Inputs>({
    buy: String(first?.cost ?? 0),
    sell: String(first?.price ?? 0),
    delCharge: String(deliveryCharge),
    courier: String(deliveryCharge),
    codPct: '1',
    pack: '15',
    ad: '120',
    retRate: '12',
    orders: '600',
  });
  const n = (k: keyof Inputs) => Number(C[k]) || 0;
  const field = (k: keyof Inputs, label: string, suffix = '') => (
    <label className="fl">
      <span>
        {label}
        <span className="muted" style={{ fontWeight: 500 }}>
          {suffix}
        </span>
      </span>
      <input
        className="inp num"
        inputMode="decimal"
        value={C[k]}
        onChange={(e) => setC({ ...C, [k]: e.target.value.replace(/[^\d.]/g, '') })}
      />
    </label>
  );

  const revenue = n('sell') + n('delCharge');
  const cod = Math.round((revenue * n('codPct')) / 100);
  const perDelivered = revenue - n('buy') - n('courier') - cod - n('pack');
  const returnLoss = n('courier') * 1.5 + n('pack');
  const r = n('retRate') / 100;
  const expected = Math.round(perDelivered * (1 - r) - returnLoss * r - n('ad'));
  const margin = n('sell') ? Math.round((expected / n('sell')) * 100) : 0;
  const breakAd = Math.round(perDelivered * (1 - r) - returnLoss * r);
  const breakRet =
    perDelivered - n('ad') > 0
      ? Math.min(100, Math.round(((perDelivered - n('ad')) / (perDelivered + returnLoss)) * 100))
      : 0;
  const month = expected * n('orders');
  const good = expected > 0;
  const lines: [string, number, string][] = [
    ['Customer pays', revenue, 'var(--info)'],
    ['Buy price', -n('buy'), 'var(--slate)'],
    ['Courier charge', -n('courier'), 'var(--violet)'],
    ['COD charge', -cod, 'var(--violet)'],
    ['Packing', -n('pack'), 'var(--slate)'],
  ];

  return (
    <div className="pos" style={{ gridTemplateColumns: '400px 1fr' }}>
      <div
        className="card"
        style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}
      >
        <h2 className="section-title">Your numbers</h2>
        <label className="fl">
          Start from a product
          <select
            className="inp"
            value={pid}
            onChange={(e) => {
              setPid(e.target.value);
              const p = products.find((x) => x.id === e.target.value);
              if (p) setC({ ...C, buy: String(p.cost ?? 0), sell: String(p.price) });
            }}
          >
            <option value="">Custom product</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.cost === null ? ' (no cost set)' : ''}
              </option>
            ))}
          </select>
        </label>
        <div className="grid2">
          {field('buy', 'Buy price', ' ৳')}
          {field('sell', 'Sell price', ' ৳')}
        </div>
        <div className="grid2">
          {field('delCharge', 'Delivery charge taken', ' ৳')}
          {field('courier', 'Courier charge', ' ৳')}
        </div>
        <div className="grid2">
          {field('codPct', 'COD charge', ' %')}
          {field('pack', 'Packing cost', ' ৳')}
        </div>
        <div className="grid2">
          {field('ad', 'Ad cost per order', ' ৳')}
          {field('retRate', 'Return rate', ' %')}
        </div>
        {field('orders', 'Orders per month')}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="kpis" style={{ gridTemplateColumns: 'repeat(3,minmax(0,1fr))', margin: 0 }}>
          <div
            className="card kpi"
            style={{ ['--k' as string]: good ? 'var(--ok)' : 'var(--bad)' }}
          >
            <div className="lbl">
              <Icon name="cash" />
              Real profit per order
            </div>
            <div className="val num" style={{ color: good ? 'var(--ok)' : 'var(--bad)' }}>
              {tk(expected)}
            </div>
            <div className="hint">
              After ads and {C.retRate || 0}% returns · {margin}% of sell price
            </div>
          </div>
          <div className="card kpi" style={{ ['--k' as string]: 'var(--brand)' }}>
            <div className="lbl">
              <Icon name="hist" />
              Monthly profit
            </div>
            <div className="val num">{tk(month)}</div>
            <div className="hint">{C.orders || 0} orders a month</div>
          </div>
          <div className="card kpi" style={{ ['--k' as string]: 'var(--info)' }}>
            <div className="lbl">
              <Icon name="box" />
              If delivered
            </div>
            <div className="val num">{tk(perDelivered)}</div>
            <div className="hint">Before ads and returns</div>
          </div>
        </div>
        <div className="card chart-card">
          <h2 className="section-title">One delivered order</h2>
          <div className="wf">
            {lines.map(([l, v, c]) => (
              <div key={l} className="wf-row">
                <span>{l}</span>
                <div className="bar wf-bar">
                  <i
                    style={{
                      width: `${revenue ? (Math.abs(v) / revenue) * 100 : 0}%`,
                      background: c,
                    }}
                  ></i>
                </div>
                <b className="num">
                  {v < 0 ? '−' : ''}
                  {tk(Math.abs(v))}
                </b>
              </div>
            ))}
            <div className="wf-row wf-total">
              <span>Left for you</span>
              <div className="bar wf-bar">
                <i
                  style={{
                    width: `${revenue ? (Math.max(0, perDelivered) / revenue) * 100 : 0}%`,
                    background: 'var(--ok)',
                  }}
                ></i>
              </div>
              <b className="num">{tk(perDelivered)}</b>
            </div>
          </div>
        </div>
        <div className="grid2">
          <div className="card chart-card">
            <div className="small muted">Highest ad cost you can afford per order</div>
            <div className="amt num" style={{ fontSize: 26 }}>
              {tk(Math.max(0, breakAd))}
            </div>
            <div
              className={n('ad') > breakAd ? 'small' : 'small muted'}
              style={n('ad') > breakAd ? { color: 'var(--bad)', fontWeight: 700 } : undefined}
            >
              {n('ad') > breakAd
                ? 'Your ad cost is above this. You lose money on every order.'
                : `You are spending ${tk(n('ad'))}, ${tk(breakAd - n('ad'))} below the limit.`}
            </div>
          </div>
          <div className="card chart-card">
            <div className="small muted">Highest return rate before loss</div>
            <div className="amt num" style={{ fontSize: 26 }}>
              {breakRet}%
            </div>
            <div className="small muted">
              With {tk(n('ad'))} ad cost per order. Each return costs about {tk(returnLoss)}.
            </div>
          </div>
        </div>
        <div className="card chart-card">
          <h2 className="section-title">What-if: return rate vs ad cost</h2>
          <div className="tbl-wrap">
            <table className="simple" style={{ marginTop: 8, minWidth: 520 }}>
              <thead>
                <tr>
                  <th>Ad cost ↓ / Return →</th>
                  {[5, 10, 15, 20, 30].map((x) => (
                    <th key={x} className="num">
                      {x}%
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[50, 100, 150, 200, 300].map((ad) => (
                  <tr key={ad}>
                    <td className="num">
                      <b>{tk(ad)}</b>
                    </td>
                    {[5, 10, 15, 20, 30].map((rr) => {
                      const v = Math.round(
                        perDelivered * (1 - rr / 100) - (returnLoss * rr) / 100 - ad,
                      );
                      return (
                        <td
                          key={rr}
                          className="num"
                          style={{
                            fontWeight: 700,
                            color: v > 0 ? 'var(--ok)' : 'var(--bad)',
                            background:
                              v > 0
                                ? `color-mix(in srgb,var(--ok) ${Math.min(22, v / 8)}%,transparent)`
                                : 'var(--bad-soft)',
                          }}
                        >
                          {tk(v)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
