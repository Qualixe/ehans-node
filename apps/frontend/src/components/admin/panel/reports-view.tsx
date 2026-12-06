'use client';

import { REPORT_PRESETS, type ReportPreset, type SalesReport } from '@ehans/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Icon } from '../demo-icon';
import { MissingCostNotice } from '../header-notice';
import { Avatar, tk, ToastProvider, useCopy } from './panel-ui';

const PRESET_LABEL: Record<ReportPreset, string> = {
  today: 'Today',
  yesterday: 'Yesterday',
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  thismonth: 'This month',
  lastmonth: 'Last month',
  custom: 'Custom',
};

const fmtDay = (day: string, o: Intl.DateTimeFormatOptions) =>
  new Date(`${day}T12:00:00+06:00`).toLocaleDateString('en-GB', { ...o, timeZone: 'Asia/Dhaka' });
const long = (day: string) => fmtDay(day, { day: 'numeric', month: 'short', year: 'numeric' });

/** One line of the profit calculation (demo fl-r). */
function Line({
  label,
  n,
  v,
  kind = '',
  note,
}: {
  label: string;
  n?: number;
  v: number;
  kind?: '' | 'minus' | 'plus' | 'eq' | 'eq big' | 'final';
  note?: string;
}) {
  const sign = kind === 'minus' ? '−' : kind === 'plus' ? '+' : /eq|final/.test(kind) ? '=' : '';
  return (
    <div className={`fl-r ${kind}`}>
      <span className="fl-s">{sign}</span>
      <span className="fl-l">
        {label}
        {note ? <small>{note}</small> : null}
      </span>
      <span className="fl-n num">
        {n === undefined ? '' : `${n} ${n === 1 ? 'order' : 'orders'}`}
      </span>
      <b className="fl-v num">
        {kind === 'minus' ? `−${tk(Math.abs(v))}` : kind === 'plus' ? `+${tk(Math.abs(v))}` : tk(v)}
      </b>
    </div>
  );
}

export function ReportsView({ r }: { r: SalesReport }) {
  return (
    <ToastProvider>
      <Reports r={r} />
    </ToastProvider>
  );
}

/** Reports (client's final demo pageReports): the profit calculation for a date range. */
function Reports({ r }: { r: SalesReport }) {
  const router = useRouter();
  const copy = useCopy();
  const [from, setFrom] = useState(r.range.from);
  const [to, setTo] = useState(r.range.to);
  // ads and other costs start from Accounts; the owner can type another figure to try it
  const [ads, setAds] = useState(String(r.accounts.ads || ''));
  const [other, setOther] = useState(
    String(r.accounts.otherCosts > 0 ? r.accounts.otherCosts : ''),
  );
  const num = (s: string) => Number(s.replace(/[^\d]/g, '')) || 0;

  const go = (preset: ReportPreset, f = from, t = to) =>
    router.push(
      preset === 'custom'
        ? `/admin/reports?preset=custom&from=${f}&to=${t}`
        : `/admin/reports?preset=${preset}`,
    );

  const D = r.delivery;
  const shipCollected = D.inside.collected + D.outside.collected;
  const courierCost = D.inside.paid + D.outside.paid;
  const shipBal = shipCollected - courierCost;
  const parcels = D.inside.parcels + D.outside.parcels;
  const deliveredParcels = parcels - D.inside.returned - D.outside.returned;
  const finalProfit = r.profit + shipBal - num(ads) - num(other);
  const sold = r.sold.count;

  const cards: [string, string | number, string][] = [
    ['Cancelled', r.cancelled.count, `${tk(r.cancelled.value)} order value lost`],
    ['Fake orders', r.fake.count, `${tk(r.fake.value)} order value lost`],
    ['Returned', r.returned.count, `${tk(r.returned.value)} came back`],
    ['Average order value', tk(sold ? r.sales / sold : 0), 'Sales ÷ sold orders, no delivery'],
    ['Units sold', r.units, 'Pieces in sold orders'],
    ['Discount given', tk(r.discount), `On ${r.discountOrders} orders`],
    [
      'Average shipping',
      tk(deliveredParcels > 0 ? shipCollected / deliveredParcels : 0),
      'Delivery charge per delivered parcel',
    ],
    [
      'Repeat customers',
      `${r.received.count ? Math.round((r.repeatOrders / r.received.count) * 100) : 0}%`,
      `${r.repeatOrders} of ${r.received.count} orders came from returning customers`,
    ],
  ];
  const pmax = Math.max(1, ...r.products.map((x) => x.orders));
  const smax = Math.max(1, ...r.sources.map((x) => x.count));
  const units = r.products.reduce((n, x) => n + x.units, 0);
  const revenue = r.products.reduce((n, x) => n + x.revenue, 0);
  const buying = r.products.reduce((n, x) => n + x.buyingCost, 0);

  const summary = () =>
    [
      `Sales report ${r.range.from} to ${r.range.to}`,
      `Orders received: ${r.received.count} (${tk(r.received.value)})`,
      `Cancelled: ${r.cancelled.count} (${tk(r.cancelled.value)})`,
      `Fake: ${r.fake.count} (${tk(r.fake.value)})`,
      `Not confirmed yet: ${r.notConfirmed.count} (${tk(r.notConfirmed.value)})`,
      `Confirmed: ${r.confirmed.count} (${tk(r.confirmed.value)})`,
      `Returned: ${r.returned.count} (${tk(r.returned.value)})`,
      `Sold: ${r.sold.count} (${tk(r.sold.value)})`,
      `Discount: ${tk(r.discount)}`,
      `Sales: ${tk(r.sales)}`,
      `Product cost: ${tk(r.buyingCost)}`,
      `Profit: ${tk(r.profit)}`,
      `Delivery surplus/loss: ${tk(shipBal)}`,
      `Ad cost: ${tk(num(ads))}`,
      `Other costs: ${tk(num(other))}`,
      `Final profit: ${tk(finalProfit)}`,
      `Delivery charge collected: ${tk(shipCollected)} · paid to couriers: ${tk(courierCost)}`,
    ].join('\n');

  return (
    <div className="rep simple-rep">
      <MissingCostNotice n={r.missingCost} />
      <div className="rep-head">
        <div>
          <h2 className="dash-h">Sales report</h2>
          <div className="small muted">
            {long(r.range.from)} – {long(r.range.to)}
          </div>
        </div>
        <button type="button" className="btn" onClick={() => copy(summary(), 'Summary copied')}>
          <Icon name="copy" />
          Copy summary
        </button>
      </div>

      <div className="card rep-f">
        <div className="rf-line">
          <div className="rchips">
            {REPORT_PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                className={`rchip ${r.range.preset === p ? 'on' : ''}`}
                onClick={() => go(p)}
              >
                {PRESET_LABEL[p]}
              </button>
            ))}
          </div>
          {r.range.preset === 'custom' ? (
            <div className="rep-dates">
              <input
                className="inp"
                type="date"
                aria-label="Start date"
                value={from}
                max={r.range.today}
                onChange={(e) => {
                  setFrom(e.target.value);
                  if (e.target.value) go('custom', e.target.value, to);
                }}
              />
              <span className="muted small">to</span>
              <input
                className="inp"
                type="date"
                aria-label="End date"
                value={to}
                max={r.range.today}
                onChange={(e) => {
                  setTo(e.target.value);
                  if (e.target.value) go('custom', from, e.target.value);
                }}
              />
            </div>
          ) : null}
        </div>
      </div>

      <div className="top3">
        <div className="card t3">
          <span>Orders received</span>
          <b className="num">{r.received.count}</b>
          <small>{tk(r.received.value)} product value</small>
        </div>
        <div className="card t3">
          <span>Sales</span>
          <b className="num">{tk(r.sales)}</b>
          <small>{sold} sold orders, after discount</small>
        </div>
        <div className="card t3">
          <span>Profit</span>
          <b className="num" style={{ color: r.profit >= 0 ? 'var(--ok)' : 'var(--bad)' }}>
            {tk(r.profit)}
          </b>
          <small>Sales − product buying cost</small>
        </div>
        <div className="card t3 dark">
          <span>{finalProfit < 0 ? 'Final loss' : 'Final profit'}</span>
          <b className="num">{tk(finalProfit)}</b>
          <small>After delivery, ads &amp; other costs</small>
        </div>
      </div>

      <div className="dgrid2 flowgrid">
        <div className="card dc">
          <div className="dc-h">
            <h3>Profit calculation</h3>
            <span className="small muted">Product value only · delivery charge is separate</span>
          </div>
          <div className="flow">
            <Line label="All orders received" n={r.received.count} v={r.received.value} />
            <Line label="Cancelled" n={r.cancelled.count} v={r.cancelled.value} kind="minus" />
            <Line label="Fake orders" n={r.fake.count} v={r.fake.value} kind="minus" />
            <Line
              label="Not confirmed yet"
              n={r.notConfirmed.count}
              v={r.notConfirmed.value}
              kind="minus"
              note="Pending, call not received, follow up"
            />
            <Line label="Confirmed orders" n={r.confirmed.count} v={r.confirmed.value} kind="eq" />
            <Line
              label="Returned"
              n={r.returned.count}
              v={r.returned.value}
              kind="minus"
              note="Came back from courier"
            />
            <Line
              label="Sold orders"
              n={r.sold.count}
              v={r.sold.value}
              kind="eq"
              note={
                r.onTheWay.count
                  ? `${r.onTheWay.count} still on the way · ${tk(r.onTheWay.value)}`
                  : undefined
              }
            />
            <Line label="Discount given" v={r.discount} kind="minus" />
            <Line label="Sales" v={r.sales} kind="eq" />
            <Line
              label="Product buying cost"
              v={r.buyingCost}
              kind="minus"
              note="Cost per item × pieces sold"
            />
            <Line label="Profit" v={r.profit} kind="eq big" />
            <div className="fl-split">
              <div>
                <span>Sure profit</span>
                <b className="num">{tk(r.sureProfit)}</b>
                <small>Delivered orders</small>
              </div>
              <div>
                <span>Expected profit</span>
                <b className="num">{tk(r.expectedProfit)}</b>
                <small>{r.onTheWay.count} orders still on the way · some may return</small>
              </div>
            </div>
            <Line
              label={shipBal >= 0 ? 'Delivery surplus' : 'Delivery loss'}
              v={shipBal}
              kind={shipBal >= 0 ? 'plus' : 'minus'}
              note="Delivery charge collected − paid to couriers, incl. returns"
            />
            <div className="fl-r minus inp-r">
              <span className="fl-s">−</span>
              <span className="fl-l">
                Facebook ad cost
                <small>
                  {r.accounts.ads
                    ? `${tk(r.accounts.ads)} recorded in Accounts · type another to try`
                    : 'Nothing recorded in Accounts for this period'}
                </small>
              </span>
              <span></span>
              <input
                className="inp num"
                value={ads}
                placeholder="0"
                inputMode="numeric"
                aria-label="Facebook ad cost"
                onChange={(e) => setAds(e.target.value)}
              />
            </div>
            <div className="fl-r minus inp-r">
              <span className="fl-s">−</span>
              <span className="fl-l">
                Other costs
                <small>
                  {r.accounts.otherCosts > 0 ? (
                    `${tk(r.accounts.otherCosts)} expenses in Accounts (salary, rent, bills…)`
                  ) : (
                    <Link href="/admin/accounts/transactions">Record expenses in Accounts</Link>
                  )}
                </small>
              </span>
              <span></span>
              <input
                className="inp num"
                value={other}
                placeholder="0"
                inputMode="numeric"
                aria-label="Other costs"
                onChange={(e) => setOther(e.target.value)}
              />
            </div>
            <Line
              label={finalProfit < 0 ? 'Final loss' : 'Final profit'}
              v={finalProfit}
              kind="final"
            />
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card dc">
            <div className="dc-h">
              <h3>Delivery charge</h3>
              <span className="small muted">The difference goes into final profit</span>
            </div>
            <div className="flow">
              <Line
                label="Collected from customers"
                n={deliveredParcels}
                v={shipCollected}
                note="Delivery charge on parcels that weren't returned"
              />
              <Line
                label="Paid to courier"
                n={parcels}
                v={courierCost}
                kind="minus"
                note="Courier fee + 1% COD, returns cost 1.5× the fee"
              />
              <div className="fl-r eq big">
                <span className="fl-s">=</span>
                <span className="fl-l">{shipBal >= 0 ? 'Delivery surplus' : 'Delivery loss'}</span>
                <span></span>
                <b
                  className="fl-v num"
                  style={{ color: shipBal >= 0 ? 'var(--ok)' : 'var(--bad)' }}
                >
                  {tk(shipBal)}
                </b>
              </div>
            </div>
            <div className="zsplit">
              {(
                [
                  ['Inside Dhaka', D.inside],
                  ['Outside Dhaka', D.outside],
                ] as const
              ).map(([l, z]) => {
                const diff = z.collected - z.paid;
                return (
                  <div key={l}>
                    <span>{l}</span>
                    <b className="num" style={{ color: diff >= 0 ? 'var(--ok)' : 'var(--bad)' }}>
                      {diff >= 0 ? '+' : '−'}
                      {tk(Math.abs(diff))}
                    </b>
                    <small>
                      {z.parcels} parcels{z.returned ? ` · ${z.returned} returned` : ''}
                    </small>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="card dc">
            <div className="dc-h">
              <h3>Where orders came from</h3>
            </div>
            <div className="clist">
              {r.sources.length ? (
                r.sources.map((s) => (
                  <div
                    className="crow"
                    style={{ gridTemplateColumns: '100px 1fr 30px 74px' }}
                    key={s.source}
                  >
                    <b className="small">{s.source}</b>
                    <span className="pipe-b">
                      <i style={{ width: `${(s.count / smax) * 100}%` }}></i>
                    </span>
                    <b className="num small" style={{ textAlign: 'right' }}>
                      {s.count}
                    </b>
                    <span className="small muted num" style={{ textAlign: 'right' }}>
                      {tk(s.value)}
                    </span>
                  </div>
                ))
              ) : (
                <div className="empty">No orders in this period</div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="big8">
        {cards.map(([l, v, n]) => (
          <div className="card b8" key={l}>
            <div className="b8-l">{l}</div>
            <div className="b8-v num">{v}</div>
            <div className="b8-n">{n}</div>
          </div>
        ))}
      </div>

      <div className="card dc">
        <div className="dc-h">
          <h3>Products</h3>
          <span className="small muted">Most ordered first · sold orders · before discount</span>
        </div>
        <div className="tbl-wrap">
          <table className="simple st">
            <thead>
              <tr>
                <th>Product</th>
                <th style={{ textAlign: 'right' }}>Orders</th>
                <th style={{ textAlign: 'right' }}>Units</th>
                <th style={{ textAlign: 'right' }}>Avg. price</th>
                <th style={{ textAlign: 'right' }}>Revenue</th>
                <th style={{ textAlign: 'right' }}>Buying cost</th>
                <th style={{ textAlign: 'right' }}>Profit</th>
                <th style={{ textAlign: 'right' }}>Returns</th>
              </tr>
            </thead>
            <tbody>
              {r.products.length ? (
                r.products.map((x) => (
                  <tr key={x.productId}>
                    <td>
                      <div className="row">
                        <div
                          className="thumb"
                          style={{ width: 28, height: 28, overflow: 'hidden' }}
                        >
                          {x.image ? <img className="pi-photo" src={x.image} alt="" /> : null}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <b className="small">{x.name}</b>
                          <span
                            className="pipe-b"
                            style={{ display: 'block', width: 140, height: 4, marginTop: 4 }}
                          >
                            <i style={{ width: `${(x.orders / pmax) * 100}%` }}></i>
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="num" style={{ textAlign: 'right' }}>
                      <b>{x.orders}</b>
                    </td>
                    <td className="num" style={{ textAlign: 'right' }}>
                      {x.units}
                    </td>
                    <td className="num" style={{ textAlign: 'right' }}>
                      {tk(x.units ? x.revenue / x.units : 0)}
                    </td>
                    <td className="num" style={{ textAlign: 'right' }}>
                      <b>{tk(x.revenue)}</b>
                    </td>
                    <td className="num muted" style={{ textAlign: 'right' }}>
                      {tk(x.buyingCost)}
                    </td>
                    <td
                      className="num"
                      style={{ textAlign: 'right', color: 'var(--ok)', fontWeight: 700 }}
                    >
                      {tk(x.revenue - x.buyingCost)}
                    </td>
                    <td className="num" style={{ textAlign: 'right' }}>
                      {x.returns || '—'}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8}>
                    <div className="empty">No sales in this period</div>
                  </td>
                </tr>
              )}
              {r.products.length ? (
                <tr className="tot">
                  <td>Total</td>
                  <td></td>
                  <td className="num" style={{ textAlign: 'right' }}>
                    {units}
                  </td>
                  <td></td>
                  <td className="num" style={{ textAlign: 'right' }}>
                    {tk(revenue)}
                  </td>
                  <td className="num" style={{ textAlign: 'right' }}>
                    {tk(buying)}
                  </td>
                  <td className="num" style={{ textAlign: 'right' }}>
                    {tk(revenue - buying)}
                  </td>
                  <td className="num" style={{ textAlign: 'right' }}>
                    {r.returned.count}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>

      <div className="dgrid2">
        <div className="card dc">
          <div className="dc-h">
            <h3>Day by day</h3>
            <span className="small muted">Newest day first</span>
          </div>
          <div className="tbl-wrap">
            <table className="simple st">
              <thead>
                <tr>
                  <th>Date</th>
                  <th style={{ textAlign: 'right' }}>Orders</th>
                  <th style={{ textAlign: 'right' }}>Order value</th>
                  <th style={{ textAlign: 'right' }}>Confirmed</th>
                  <th style={{ textAlign: 'right' }}>Cancel / fake</th>
                  <th style={{ textAlign: 'right' }}>Sales</th>
                  <th style={{ textAlign: 'right' }}>Profit</th>
                </tr>
              </thead>
              <tbody>
                {r.days.length ? (
                  r.days.map((d) => (
                    <tr key={d.day}>
                      <td>
                        <b>{fmtDay(d.day, { weekday: 'short', day: 'numeric', month: 'short' })}</b>
                      </td>
                      <td className="num" style={{ textAlign: 'right' }}>
                        {d.orders}
                      </td>
                      <td className="num" style={{ textAlign: 'right' }}>
                        {tk(d.value)}
                      </td>
                      <td className="num" style={{ textAlign: 'right' }}>
                        {d.confirmed}
                      </td>
                      <td className="num" style={{ textAlign: 'right' }}>
                        {d.cancelled || '—'}
                      </td>
                      <td className="num" style={{ textAlign: 'right' }}>
                        <b>{tk(d.sales)}</b>
                      </td>
                      <td className="num" style={{ textAlign: 'right', color: 'var(--ok)' }}>
                        {tk(d.profit)}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7}>
                      <div className="empty">No orders in this period</div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
        <div className="card dc">
          <div className="dc-h">
            <h3>Team work</h3>
          </div>
          {r.team.length ? (
            <table className="mini st">
              <thead>
                <tr>
                  <th></th>
                  <th>Confirm</th>
                  <th>Ready</th>
                  <th>Cancel</th>
                  <th>Fake</th>
                </tr>
              </thead>
              <tbody>
                {r.team.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <div className="row" style={{ gap: 8 }}>
                        <Avatar name={t.name} src={t.avatar} size={28} />
                        <b className="small">{t.name}</b>
                      </div>
                    </td>
                    <td className="num">
                      <b>{t.confirmed}</b>
                    </td>
                    <td className="num">{t.ready}</td>
                    <td className="num">{t.cancelled}</td>
                    <td className="num">{t.fake}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="empty">No team activity in this period</div>
          )}
        </div>
      </div>
    </div>
  );
}
