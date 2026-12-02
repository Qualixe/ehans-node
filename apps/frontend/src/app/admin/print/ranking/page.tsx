import {
  RANKING_PERIOD_LABELS,
  RANKING_PERIODS,
  type RankingPeriod,
  type RankingSheet,
} from '@ehans/shared';
import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { PrintButton } from '../../invoice/[number]/print-button';
import { adminApi } from '@/lib/admin/session';
import { getStoreSettings } from '@/lib/store-settings';
import { CsvButton } from './csv-button';

export const metadata: Metadata = { title: 'Agent ranking', robots: { index: false } };

const tk = (n: number) => `৳${Math.round(n).toLocaleString('en-US')}`;
const MEDALS = ['🥇', '🥈', '🥉'];

// the demo's ranking sheet (rs-*), printed A4 landscape
const CSS = `
@page{size:A4 landscape;margin:10mm}
.rk{min-height:100vh;padding:24px;font:13px/1.45 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#1F2329;background:#f3f4f6}
.rk .bar{max-width:1100px;margin:0 auto 16px;display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.rk .bar a{padding:6px 10px;border-radius:8px;background:#fff;border:1px solid #e5e7eb;color:#111827;text-decoration:none;font-weight:600}
.rk .bar a.on{background:#111827;color:#fff;border-color:#111827}
.rk .bar .sp{flex:1}
.rk .bar button{background:#ff5554;color:#fff;border:0;border-radius:8px;padding:8px 14px;font-weight:600;cursor:pointer}
.rk .bar button.ghost{background:#fff;color:#111827;border:1px solid #e5e7eb}
.rs{max-width:1100px;margin:0 auto;background:#fff;color:#1F2329;padding:26px 30px;border-radius:6px;box-shadow:0 2px 10px rgba(0,0,0,.06);font-size:12.5px}
.rs-h{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #1F2329;padding-bottom:12px;margin-bottom:14px}
.rs-h h2{margin:0;font-size:22px}.rs-h span{font-size:11.5px;color:#6E6E78}
.rs-brand{display:flex;align-items:center;gap:10px}.rs-brand b{display:block;font-size:15px}.rs-brand span{font-size:11px;color:#6E6E78}
.rs-logo{width:34px;height:34px;border-radius:9px;background:#ff5554;color:#fff;display:grid;place-items:center;font-weight:800;font-size:18px;overflow:hidden}
.rs-logo img{width:100%;height:100%;object-fit:contain;background:#fff}
.rs-t{width:100%;border-collapse:collapse}
.rs-t th{text-align:left;font-size:10.5px;letter-spacing:.05em;text-transform:uppercase;color:#6E6E78;padding:8px 9px;border-bottom:1px solid #D9D9DE;background:#F6F6F7}
.rs-t td{padding:9px;border-bottom:1px solid #ECECEF}.rs-t .n{text-align:right}
.rs-t tr.rs-top td{background:#FBF6E6}
.rs-t tfoot td{border-top:2px solid #1F2329;border-bottom:0;background:#F6F6F7}
.rs-note{margin-top:10px;font-size:11px;color:#6E6E78}
.rs-sign{display:flex;justify-content:flex-end;margin-top:50px}
.rs-sign div{width:240px;font-size:11.5px;color:#6E6E78;text-align:center}.rs-sign i{display:block;border-top:1px solid #1F2329;margin-bottom:6px}
@media print{.rk{background:#fff;padding:0}.rk .bar{display:none}.rs{box-shadow:none;border-radius:0;padding:0;max-width:none;font-size:13.5px}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
`;

async function Sheet({
  searchParams,
}: {
  searchParams: PageProps<'/admin/print/ranking'>['searchParams'];
}) {
  const sp = await searchParams;
  await connection();
  const period = (RANKING_PERIODS as readonly string[]).includes(String(sp.period))
    ? (sp.period as RankingPeriod)
    : 'month';
  const [r, store] = await Promise.all([
    adminApi<RankingSheet>(`/ops/team/ranking?period=${period}`),
    getStoreSettings(),
  ]);
  const A = r.agents;
  const sum = (f: (x: (typeof A)[number]) => number) => A.reduce((n, x) => n + f(x), 0);
  const csv = [
    [
      'Rank',
      'Agent',
      'Ready to deliver',
      'Order value',
      'Confirmed',
      'Cancelled',
      'Fake',
      'Cancelled value',
      'Cancel rate %',
    ],
    ...A.map((x, k) => [
      k + 1,
      x.name,
      x.ready,
      x.readyValue,
      x.confirmed,
      x.cancelled,
      x.fake,
      x.cancelledValue,
      x.cancelRate,
    ]),
  ];
  const printed = new Date().toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Dhaka',
  });
  return (
    <div className="rk">
      <div className="bar">
        {RANKING_PERIODS.map((p) => (
          <a key={p} href={`/admin/print/ranking?period=${p}`} className={p === period ? 'on' : ''}>
            {RANKING_PERIOD_LABELS[p]}
          </a>
        ))}
        <span className="sp"></span>
        <CsvButton
          rows={csv}
          filename={`agent-ranking-${r.label
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '')}.csv`}
        />
        <PrintButton label="Print / Save PDF" />
      </div>
      <div className="rs">
        <div className="rs-h">
          <div className="rs-brand">
            <span className="rs-logo">
              {store.logo ? <img src={store.logo} alt="" /> : store.name.slice(0, 1)}
            </span>
            <div>
              <b>{store.name}</b>
              <span>Order team</span>
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <h2>Agent ranking</h2>
            <span>
              {r.label} · printed {printed}
            </span>
          </div>
        </div>
        <table className="rs-t">
          <thead>
            <tr>
              <th>Rank</th>
              <th>Agent</th>
              <th className="n">Ready to deliver</th>
              <th className="n">Order value</th>
              <th className="n">Confirmed</th>
              <th className="n">Cancelled</th>
              <th className="n">Fake</th>
              <th className="n">Cancelled value</th>
              <th className="n">Cancel rate</th>
            </tr>
          </thead>
          <tbody>
            {A.length ? (
              A.map((x, k) => (
                <tr key={x.id} className={k === 0 ? 'rs-top' : ''}>
                  <td>
                    <b>
                      {MEDALS[k] ?? ''} {k + 1}
                    </b>
                  </td>
                  <td>
                    <b>{x.name}</b>
                  </td>
                  <td className="n">
                    <b>{x.ready}</b>
                  </td>
                  <td className="n">{tk(x.readyValue)}</td>
                  <td className="n">{x.confirmed}</td>
                  <td className="n">{x.cancelled}</td>
                  <td className="n">{x.fake}</td>
                  <td className="n">{tk(x.cancelledValue)}</td>
                  <td className="n">{x.cancelRate}%</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={9} style={{ textAlign: 'center', color: '#6E6E78' }}>
                  No team activity in this period.
                </td>
              </tr>
            )}
          </tbody>
          {A.length ? (
            <tfoot>
              <tr>
                <td></td>
                <td>
                  <b>Whole team</b>
                </td>
                <td className="n">
                  <b>{sum((x) => x.ready)}</b>
                </td>
                <td className="n">
                  <b>{tk(sum((x) => x.readyValue))}</b>
                </td>
                <td className="n">{sum((x) => x.confirmed)}</td>
                <td className="n">{sum((x) => x.cancelled)}</td>
                <td className="n">{sum((x) => x.fake)}</td>
                <td className="n">{tk(sum((x) => x.cancelledValue))}</td>
                <td></td>
              </tr>
            </tfoot>
          ) : null}
        </table>
        <div className="rs-note">
          Ranked by orders taken to Ready to deliver. When two agents are equal, the one with fewer
          cancels ranks higher.
        </div>
        <div className="rs-sign">
          <div>
            <i></i>
            Approved by · {store.name}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Printable agent ranking sheet (Team activity → Ranking sheet). */
export default function RankingPrintPage({ searchParams }: PageProps<'/admin/print/ranking'>) {
  return (
    <>
      <style>{CSS}</style>
      <Suspense fallback={null}>
        <Sheet searchParams={searchParams} />
      </Suspense>
    </>
  );
}
