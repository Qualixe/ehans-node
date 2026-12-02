'use client';

import type { ProductEconomics } from '@ehans/shared';
import { type ReactNode, useState } from 'react';
import { Icon } from '../demo-icon';
import { tk } from '../panel/panel-ui';

interface Inputs {
  buy: string;
  sell: string;
  qty: string;
  delCharge: string;
  courier: string;
  codPct: string;
  pack: string;
  cancelRate: string;
  retRate: string;
  partRate: string;
  rate: string;
  adUsd: string;
  target: string;
  budget: string;
}

const usd = (v: number) => `$${(Math.round(v * 100) / 100).toFixed(2)}`;

/** Finance → Profit calculator (client's final demo pageCalc): what-if, nothing is saved. */
export function ProfitCalculator({
  products,
  inside,
  outside,
}: {
  products: ProductEconomics[];
  inside: number;
  outside: number;
}) {
  const first = products.find((p) => p.cost !== null) ?? products[0];
  const [pid, setPid] = useState(first?.id ?? '');
  const [zone, setZone] = useState<'in' | 'out'>('in');
  const [C, setC] = useState<Inputs>({
    buy: String(first?.cost ?? 0),
    sell: String(first?.price ?? 0),
    qty: '1',
    delCharge: String(inside),
    courier: String(inside),
    codPct: '1',
    pack: '15',
    cancelRate: '10',
    retRate: '12',
    partRate: '5',
    rate: '125',
    adUsd: '0.6',
    target: '50',
    budget: '20',
  });
  const n = (k: keyof Inputs) => Number(C[k]) || 0;
  const set = (k: keyof Inputs, v: string) =>
    setC((c) => ({ ...c, [k]: v.replace(/[^\d.]/g, '') }));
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
        onChange={(e) => set(k, e.target.value)}
      />
    </label>
  );
  const box = (i: number, title: string, body: ReactNode) => (
    <div className="calc-fb">
      <div className="calc-st">
        <i>{i}</i>
        {title}
      </div>
      {body}
    </div>
  );

  // the model (demo calcModel)
  const q = Math.max(1, n('qty'));
  const rate = n('rate') || 1;
  const prodVal = n('sell') * q;
  const orderTotal = prodVal + n('delCharge');
  const buy = n('buy') * q;
  const perDelivered =
    orderTotal - buy - n('courier') - Math.round((orderTotal * n('codPct')) / 100) - n('pack');
  const perPartial =
    prodVal - buy - n('courier') - Math.round((prodVal * n('codPct')) / 100) - n('pack');
  // a return costs the courier fee and half again (as in the reports), plus packing
  const returnLoss = Math.round(n('courier') * 1.5) + n('pack');
  const c = Math.min(1, n('cancelRate') / 100);
  const r = n('retRate') / 100;
  const pr = n('partRate') / 100;
  const shipVal = Math.max(0, 1 - r - pr) * perDelivered + pr * perPartial - r * returnLoss;
  const beforeAd = Math.round((1 - c) * shipVal);

  const roas = (adT: number) => (adT > 0 ? (orderTotal / adT).toFixed(2) : '—');
  const target = n('target');
  const ad = Math.round(n('adUsd') * rate);
  const profit = beforeAd - ad;
  const maxUsd = Math.max(0, beforeAd / rate);
  const tgtAd = beforeAd - target;
  const tgtUsd = Math.max(0, tgtAd / rate);
  const st = (p: number): [string, string, string] =>
    p <= 0
      ? ['loss', 'Loss', 'var(--bad)']
      : p < target
        ? ['thin', 'Thin profit', 'var(--warn)']
        : ['good', 'Good', 'var(--ok)'];
  const [zk, zl, zc] = beforeAd <= 0 ? (['loss', 'Loss', 'var(--bad)'] as const) : st(profit);
  const msg =
    beforeAd <= 0
      ? 'This product loses money even before ads. Raise the price or lower the costs.'
      : zk === 'loss'
        ? `You lose ${tk(-profit)} on every order. Bring the cost per order under ${usd(maxUsd)}.`
        : zk === 'thin'
          ? `Only ${tk(profit)} profit per order, less than the ${tk(target)} you want. Aim for ${usd(tgtUsd)} or lower.`
          : `You make ${tk(profit)} on every order. You can spend up to ${usd(maxUsd)} before it turns to loss.`;
  const scale = Math.max(maxUsd * 1.45, n('adUsd') * 1.1, 0.3);
  const pos = (v: number) => Math.max(0, Math.min(100, (v / scale) * 100));

  // cost per order ladder
  const nice = [0.05, 0.1, 0.2, 0.25, 0.5, 1, 2];
  const step = nice.find((x) => (maxUsd * 1.6) / x <= 9) ?? 2;
  let vals: number[] = [];
  for (let v = step; v <= Math.max(maxUsd * 1.6, n('adUsd')) + 1e-9 && vals.length < 10; v += step)
    vals.push(+v.toFixed(2));
  vals.push(+n('adUsd').toFixed(2));
  vals = [...new Set(vals)].filter((v) => v > 0).sort((a, b) => a - b);

  // every 100 orders
  const N = 100;
  const nC = Math.round(N * c);
  const nS = N - nC;
  const nR = Math.round(nS * r);
  const nP = Math.round(nS * pr);
  const nD = nS - nR - nP;
  const sh = N * (1 - c);
  const mD = Math.round(sh * Math.max(0, 1 - r - pr) * perDelivered);
  const mP = Math.round(sh * pr * perPartial);
  const mR = -Math.round(sh * r * returnLoss);
  const mA = -N * ad;
  const mT = mD + mP + mR + mA;

  const B = n('budget');
  const perDay = n('adUsd') > 0 ? B / n('adUsd') : 0;
  const dayProfit = Math.round(perDay * profit);
  const needBE = beforeAd > 0 ? Math.ceil((B * rate) / beforeAd) : 0;
  const needT = tgtAd > 0 ? Math.ceil((B * rate) / tgtAd) : 0;
  const breakRet =
    1 - c > 0
      ? Math.max(
          0,
          Math.min(
            100,
            Math.round(
              (((1 - c) * ((1 - pr) * perDelivered + pr * perPartial) - ad) /
                ((1 - c) * (perDelivered + returnLoss))) *
                100,
            ),
          ),
        )
      : 0;
  const goal = (l: string, v: string, sub: string, main?: boolean) => (
    <div className={`tg-c ${main ? 'main' : ''}`}>
      <span>{l}</span>
      <b className="num">{v}</b>
      <small>{sub}</small>
    </div>
  );
  const pill = (col: string, label: string) => (
    <span
      className="pill"
      style={{ background: `color-mix(in srgb,${col} 12%,var(--surface))`, color: col }}
    >
      <span className="dot" style={{ background: col }}></span>
      {label}
    </span>
  );

  return (
    <div className="pos" style={{ gridTemplateColumns: '380px 1fr' }}>
      <div
        className="card"
        style={{
          padding: 16,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          alignSelf: 'start',
        }}
      >
        <h2 className="section-title">Your numbers</h2>
        {box(
          1,
          'Product',
          <>
            <label className="fl">
              Product
              <select
                className="inp"
                value={pid}
                onChange={(e) => {
                  setPid(e.target.value);
                  const p = products.find((x) => x.id === e.target.value);
                  if (p)
                    setC((cur) => ({ ...cur, buy: String(p.cost ?? 0), sell: String(p.price) }));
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
            <div className="grid3">
              {field('buy', 'Buy', ' ৳')}
              {field('sell', 'Sell', ' ৳')}
              {field('qty', 'Pieces', ' / order')}
            </div>
          </>,
        )}
        {box(
          2,
          'Delivery',
          <>
            <div className="row" style={{ gap: 8 }}>
              <div className="seg">
                {(['in', 'out'] as const).map((z) => (
                  <button
                    key={z}
                    type="button"
                    className={zone === z ? 'on' : ''}
                    onClick={() => {
                      setZone(z);
                      set('delCharge', String(z === 'in' ? inside : outside));
                    }}
                  >
                    {z === 'in' ? 'Inside Dhaka' : 'Outside'}
                  </button>
                ))}
              </div>
              <input
                className="inp num"
                value={C.delCharge}
                inputMode="decimal"
                style={{ flex: 1, minWidth: 0 }}
                aria-label="Delivery charge from customer"
                onChange={(e) => set('delCharge', e.target.value)}
              />
            </div>
            <div className="grid3">
              {field('courier', 'Courier', ' ৳')}
              {field('codPct', 'COD', ' %')}
              {field('pack', 'Packing', ' ৳')}
            </div>
          </>,
        )}
        {box(
          3,
          'Out of every 100 orders',
          <>
            <div className="grid3">
              {field('cancelRate', 'Cancel/fake', ' %')}
              {field('retRate', 'Return', ' %')}
              {field('partRate', 'Partial', ' %')}
            </div>
            <span className="hint-t">
              Cancel is out of all orders. Return and partial are out of shipped orders. Partial:
              product kept, delivery charge not paid.
            </span>
          </>,
        )}
        {box(
          4,
          'Facebook ads',
          <>
            <div className="grid2">
              {field('rate', 'Dollar rate', ' ৳ / $')}
              {field('adUsd', 'Cost per order now', ' $')}
            </div>
            <span className="hint-t">
              ${n('adUsd')} × {tk(rate)} = {tk(ad)} per order
            </span>
            <div className="grid2">
              {field('target', 'Profit you want', ' ৳ / order')}
              {field('budget', 'Daily budget', ' $')}
            </div>
          </>,
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="card fb-limit">
          <div
            className="row"
            style={{ justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}
          >
            <h2 className="section-title">Your Facebook targets</h2>
            {pill(zc, `${zl} at ${usd(n('adUsd'))}`)}
          </div>
          <div className="tg-grid">
            {goal(
              'Loss line',
              usd(maxUsd),
              `= ${tk(beforeAd)} per order · ROAS ${roas(beforeAd)}`,
              true,
            )}
            {goal(
              `Target for ${tk(target)} profit`,
              tgtAd > 0 ? usd(tgtUsd) : '—',
              tgtAd > 0
                ? `= ${tk(tgtAd)} per order · ROAS ${roas(tgtAd)}`
                : 'Not possible with these prices',
            )}
            {goal('You now', usd(n('adUsd')), `= ${tk(ad)} per order · ROAS ${roas(ad)}`)}
          </div>
          <div className="fb-meter">
            <i className="z-safe" style={{ width: `${pos(tgtUsd)}%` }}></i>
            <i className="z-warn" style={{ width: `${pos(maxUsd) - pos(tgtUsd)}%` }}></i>
            <i className="z-loss"></i>
            <em style={{ left: `${pos(n('adUsd'))}%` }}></em>
          </div>
          <div className="fb-scale">
            <span>$0</span>
            {tgtAd > 0 ? (
              <span style={{ left: `${pos(tgtUsd)}%` }}>{usd(tgtUsd)} target</span>
            ) : null}
            <span style={{ left: `${pos(maxUsd)}%` }}>{usd(maxUsd)} loss line</span>
          </div>
          <div className="fb-msg" style={{ color: zc }}>
            <Icon name={zk === 'good' ? 'check' : 'alert'} />
            <span>{msg}</span>
          </div>
          <p className="small muted" style={{ margin: 0 }}>
            In Ads Manager look at <b style={{ color: 'var(--ink)' }}>Cost per result</b> (keep it
            under {usd(maxUsd)}) or <b style={{ color: 'var(--ink)' }}>Purchase ROAS</b> (keep it
            above {roas(beforeAd)}). ROAS here is on the full order value {tk(orderTotal)}, the way
            the pixel reports it, before cancels and returns.
          </p>
        </div>

        <div className="card dc">
          <div className="dc-h">
            <h3>Cost per order → what you earn</h3>
            <span className="small muted">Match it with Ads Manager</span>
          </div>
          <div className="tbl-wrap">
            <table className="simple st ladder">
              <thead>
                <tr>
                  <th>Cost per order</th>
                  <th style={{ textAlign: 'right' }}>In taka</th>
                  <th style={{ textAlign: 'right' }}>ROAS</th>
                  <th style={{ textAlign: 'right' }}>Profit / order</th>
                  <th style={{ textAlign: 'right' }}>Per 100 orders</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                {vals.map((v) => {
                  const a2 = Math.round(v * rate);
                  const p = beforeAd - a2;
                  const [, l, col] = st(p);
                  const now = Math.abs(v - n('adUsd')) < 0.001;
                  return (
                    <tr key={v} className={now ? 'now' : ''}>
                      <td>
                        <b className="num">{usd(v)}</b>
                        {now ? <span className="small muted"> you now</span> : null}
                      </td>
                      <td className="num" style={{ textAlign: 'right' }}>
                        {tk(a2)}
                      </td>
                      <td className="num" style={{ textAlign: 'right' }}>
                        {roas(a2)}
                      </td>
                      <td
                        className="num"
                        style={{ textAlign: 'right', fontWeight: 700, color: col }}
                      >
                        {tk(p)}
                      </td>
                      <td className="num" style={{ textAlign: 'right' }}>
                        {tk(p * 100)}
                      </td>
                      <td>{pill(col, l)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="dgrid2">
          <div className="card dc">
            <div className="dc-h">
              <h3>Every 100 orders</h3>
              <span className="small muted">Ads are paid on all 100</span>
            </div>
            <div className="flow">
              <div className="fl-r">
                <span className="fl-s"></span>
                <span className="fl-l">
                  Delivered<small>{tk(perDelivered)} each</small>
                </span>
                <span className="fl-n num">{nD}</span>
                <b className="fl-v num">{tk(mD)}</b>
              </div>
              <div className={`fl-r ${mP >= 0 ? '' : 'minus'}`}>
                <span className="fl-s">+</span>
                <span className="fl-l">
                  Partial<small>{tk(perPartial)} each · no delivery charge</small>
                </span>
                <span className="fl-n num">{nP}</span>
                <b className="fl-v num">{tk(mP)}</b>
              </div>
              <div className="fl-r minus">
                <span className="fl-s">−</span>
                <span className="fl-l">
                  Returned<small>{tk(returnLoss)} each lost</small>
                </span>
                <span className="fl-n num">{nR}</span>
                <b className="fl-v num">−{tk(-mR)}</b>
              </div>
              <div className="fl-r">
                <span className="fl-s"></span>
                <span className="fl-l">
                  Cancel / fake<small>Nothing earned</small>
                </span>
                <span className="fl-n num">{nC}</span>
                <b className="fl-v num">{tk(0)}</b>
              </div>
              <div className="fl-r minus">
                <span className="fl-s">−</span>
                <span className="fl-l">
                  Facebook ads<small>{usd(n('adUsd'))} × 100</small>
                </span>
                <span className="fl-n num">100</span>
                <b className="fl-v num">−{tk(-mA)}</b>
              </div>
              <div className="fl-r final" style={mT < 0 ? { background: 'var(--bad)' } : undefined}>
                <span className="fl-s">=</span>
                <span className="fl-l">
                  {mT < 0 ? 'Loss' : 'Profit'}
                  <small style={{ color: '#ffffffb3' }}>
                    {tk(Math.round(mT / N))} per order placed
                  </small>
                </span>
                <span></span>
                <b className="fl-v num">{tk(mT)}</b>
              </div>
            </div>
            <p className="small muted" style={{ margin: '10px 0 0' }}>
              Returns can go up to <b style={{ color: 'var(--ink)' }}>{breakRet}%</b> before this
              turns to loss.
            </p>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="card dc">
              <div className="dc-h">
                <h3>Daily budget · ${B}</h3>
                <span className="small muted">{tk(Math.round(B * rate))} a day</span>
              </div>
              <div className="fo-list">
                <div className="fo-row">
                  <span>
                    <b className="small">Orders you get</b>
                    <small>At {usd(n('adUsd'))} per order</small>
                  </span>
                  <b className="num">{perDay ? Math.floor(perDay) : '—'}</b>
                </div>
                <div className="fo-row">
                  <span>
                    <b className="small">Needed to not lose</b>
                    <small>Orders per day</small>
                  </span>
                  <b className="num">{needBE || '—'}</b>
                </div>
                <div className="fo-row">
                  <span>
                    <b className="small">Needed for {tk(target)} per order</b>
                    <small>Orders per day</small>
                  </span>
                  <b className="num">{needT || '—'}</b>
                </div>
                <div className="fo-row">
                  <span>
                    <b className="small">Profit per day</b>
                    <small>About {tk(dayProfit * 30)} a month</small>
                  </span>
                  <b className="num" style={{ color: dayProfit >= 0 ? 'var(--ok)' : 'var(--bad)' }}>
                    {tk(dayProfit)}
                  </b>
                </div>
              </div>
            </div>
            <div className="card dc">
              <div className="dc-h">
                <h3>One delivered order</h3>
              </div>
              <div className="fo-list">
                <div className="fo-row">
                  <span className="small">Customer pays</span>
                  <b className="num">{tk(orderTotal)}</b>
                </div>
                <div className="fo-row">
                  <span className="small">− Product cost{q > 1 ? ` × ${q}` : ''}</span>
                  <b className="num">{tk(buy)}</b>
                </div>
                <div className="fo-row">
                  <span className="small">− Courier + COD + packing</span>
                  <b className="num">{tk(orderTotal - buy - perDelivered)}</b>
                </div>
                <div className="fo-row">
                  <span className="small">
                    <b>= Left before ads</b>
                  </span>
                  <b className="num" style={{ color: 'var(--ok)' }}>
                    {tk(perDelivered)}
                  </b>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
