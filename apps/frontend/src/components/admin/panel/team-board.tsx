'use client';

import { TEAM_PERIOD_LABELS, TEAM_PERIODS, type TeamAgent, type TeamBoard } from '@ehans/shared';
import Link from 'next/link';
import { useState } from 'react';
import { Icon } from '../demo-icon';
import { ago, Avatar, tk } from './panel-ui';

const RANK_CLASS = ['r1', 'r2', 'r3'];

function Rank({ i }: { i: number }) {
  return <span className={`lb-rk ${RANK_CLASS[i] ?? ''}`}>{i + 1}</span>;
}

function CancelRate({ v }: { v: number }) {
  return <span className={`lb-cx ${v >= 15 ? 'bad' : v >= 8 ? 'warn' : ''}`}>{v}%</span>;
}

/** Team activity (client's final demo pageTeam): ranking, last 3 months, cancellations, lifetime. */
export function TeamBoardScreen({ data }: { data: TeamBoard }) {
  const [cxPage, setCxPage] = useState(0);
  const A = data.agents;
  const label = TEAM_PERIOD_LABELS[data.period].toLowerCase();
  const rmax = Math.max(1, ...A.map((t) => t.ready));
  const actions = A.reduce((n, t) => n + t.actions, 0);

  const cx = [...A].sort((a, b) => b.cancelledValue - a.cancelledValue);
  const cxN = cx.reduce((n, x) => n + x.cancelled + x.fake + x.blocked, 0);
  const cxV = cx.reduce((n, x) => n + x.cancelledValue, 0);
  const cxMax = Math.max(1, ...cx.map((x) => x.cancelledValue));
  const PER = 6;
  const pages = Math.max(1, Math.ceil(cx.length / PER));
  const page = Math.min(cxPage, pages - 1);

  const L = data.lifetime;
  const lmax = Math.max(1, ...L.map((x) => x.ready));
  const wins = (id: string) => data.months.filter((m) => m.winner?.id === id).length;
  const lifeSum = (f: (x: TeamAgent) => number) => L.reduce((n, x) => n + f(x), 0);
  const lifeReady = lifeSum((x) => x.ready);
  const lifeCx = lifeSum((x) => x.cancelled + x.fake);

  return (
    <>
      <div className="tm-top">
        <div className="seg">
          {TEAM_PERIODS.map((p) => (
            <Link
              key={p}
              href={`/admin/team?period=${p}`}
              className={data.period === p ? 'on' : ''}
            >
              {TEAM_PERIOD_LABELS[p]}
            </Link>
          ))}
        </div>
        <span className="small muted">
          {actions} actions by the team · {label}
        </span>
        <span style={{ flex: 1 }}></span>
        <Link className="btn primary" href="/admin/print/ranking" target="_blank">
          <Icon name="print" />
          Ranking sheet
        </Link>
      </div>

      <div className="card lb">
        <div className="lb-h">
          <div>
            <h3>Agent ranking</h3>
            <div className="small muted">
              Ranked by orders made <b>Ready</b> · {label}
            </div>
          </div>
          <div className="lb-rule">
            <Icon name="check" />
            Fewer cancels wins a tie
          </div>
        </div>
        <table className="lb-t">
          <thead>
            <tr>
              <th style={{ width: 56 }}>Rank</th>
              <th>Agent</th>
              <th style={{ width: '26%' }}>Ready</th>
              <th className="n">Confirm</th>
              <th className="n">Cancel</th>
              <th className="n">Fake</th>
              <th className="n">Block</th>
              <th className="n">Cancel rate</th>
              <th className="n">Actions</th>
              <th>Last active</th>
            </tr>
          </thead>
          <tbody>
            {A.length ? (
              A.map((t, k) => (
                <tr
                  key={t.id}
                  className={k === 0 && t.ready ? 'lead' : ''}
                  style={{ cursor: 'default' }}
                >
                  <td>
                    <Rank i={k} />
                  </td>
                  <td>
                    <div className="lb-ag">
                      <Avatar name={t.name} src={t.avatar} size={38} />
                      <div>
                        <b>
                          {t.name}
                          {k === 0 && t.ready ? <span className="lb-crown">Top agent</span> : null}
                        </b>
                        <span>
                          <span className={`online ${t.online ? 'on' : ''}`}>
                            {t.online ? 'Online' : 'Offline'}
                          </span>
                        </span>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="lb-ready">
                      <b className="num">{t.ready}</b>
                      <span className="lb-bar">
                        <i
                          style={{
                            width: `${(t.ready / rmax) * 100}%`,
                            background: 'var(--brand)',
                          }}
                        ></i>
                      </span>
                    </div>
                    <div className="small muted">
                      {k
                        ? `${A[k - 1]!.ready - t.ready + 1} more to pass ${A[k - 1]!.name}`
                        : A[1]
                          ? `${t.ready - A[1].ready} ahead of ${A[1].name}`
                          : ''}
                    </div>
                  </td>
                  <td className="n num">{t.confirmed}</td>
                  <td className="n num">{t.cancelled}</td>
                  <td className="n num">{t.fake}</td>
                  <td className="n num">{t.blocked}</td>
                  <td className="n">
                    <CancelRate v={t.cancelRate} />
                  </td>
                  <td className="n num">{t.actions}</td>
                  <td className="small muted">{t.lastActive ? ago(t.lastActive) : '—'}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={10}>
                  <div className="empty">Nobody on the team has done anything yet.</div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="tm-grid2">
        <div className="card dc">
          <div className="dc-h">
            <h3>Top agents · last 3 months</h3>
            <span className="small muted">Monthly winner by Ready orders</span>
          </div>
          <div className="m3">
            {data.months.map((m) => (
              <div className="m3-c" key={m.label}>
                <div className="m3-l">{m.label}</div>
                {m.winner ? (
                  <>
                    <Avatar name={m.winner.name} src={m.winner.avatar} size={56} />
                    <b>{m.winner.name}</b>
                    <span className="num">
                      {m.winner.ready} Ready
                      {m.second
                        ? ` · ${m.winner.ready - m.second.ready} ahead of ${m.second.name}`
                        : ''}
                    </span>
                    <span className="m3-t">
                      🏆 Winner
                      {wins(m.winner.id) > 1 ? ` · ${wins(m.winner.id)}× in 3 months` : ''}
                    </span>
                  </>
                ) : (
                  <span className="small muted">No Ready orders</span>
                )}
              </div>
            ))}
          </div>
        </div>
        <div className="card dc">
          <div className="dc-h">
            <h3>Cancellations</h3>
            <span className="small muted">{label}</span>
          </div>
          <div className="cx-tot">
            <div>
              <span>Orders cancelled</span>
              <b className="num">{cxN}</b>
            </div>
            <div>
              <span>Value lost</span>
              <b className="num bad">{tk(cxV)}</b>
            </div>
          </div>
          <div className="cx-list">
            {cx.slice(page * PER, page * PER + PER).map((x) => {
              const n = x.cancelled + x.fake + x.blocked;
              return (
                <div className="cx-r" key={x.id}>
                  <Avatar name={x.name} src={x.avatar} size={28} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
                      <b className="small">
                        {x.name} <span className="cx-rt">{x.cancelRate}%</span>
                      </b>
                      <span className="small">
                        <b className="num">{n}</b>{' '}
                        <span className="muted">{n === 1 ? 'order' : 'orders'} ·</span>{' '}
                        <b className="num bad">{tk(x.cancelledValue)}</b>
                      </span>
                    </div>
                    <span className="cx-bar">
                      <i style={{ width: `${(x.cancelledValue / cxMax) * 100}%` }}></i>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
          {cx.length > PER ? (
            <div className="dpg">
              <span className="small muted num">
                {page * PER + 1}–{Math.min(cx.length, page * PER + PER)} of {cx.length}
              </span>
              <span className="dpg-b">
                <button type="button" disabled={!page} onClick={() => setCxPage(page - 1)}>
                  ‹
                </button>
                {Array.from({ length: pages }, (_, i) => (
                  <button
                    key={i}
                    type="button"
                    className={i === page ? 'on' : ''}
                    onClick={() => setCxPage(i)}
                  >
                    {i + 1}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={page >= pages - 1}
                  onClick={() => setCxPage(page + 1)}
                >
                  ›
                </button>
              </span>
            </div>
          ) : null}
        </div>
      </div>

      <div className="card lb">
        <div className="lb-h">
          <div>
            <h3>Lifetime performance</h3>
            <div className="small muted">
              Every order each person has taken to <b>Ready to deliver</b> since their first action
            </div>
          </div>
        </div>
        <table className="lb-t">
          <thead>
            <tr>
              <th style={{ width: 56 }}>Rank</th>
              <th>Agent</th>
              <th style={{ width: '30%' }}>Ready to deliver</th>
              <th className="n">Order value</th>
              <th className="n">Cancelled</th>
              <th className="n">Cancelled value</th>
              <th className="n">Cancel rate</th>
            </tr>
          </thead>
          <tbody>
            {L.length ? (
              L.map((x, k) => (
                <tr
                  key={x.id}
                  className={k === 0 && x.ready ? 'lead' : ''}
                  style={{ cursor: 'default' }}
                >
                  <td>
                    <Rank i={k} />
                  </td>
                  <td>
                    <div className="lb-ag">
                      <Avatar name={x.name} src={x.avatar} size={38} />
                      <div>
                        <b>
                          {x.name}
                          {k === 0 && x.ready ? <span className="lb-crown">👑</span> : null}
                        </b>
                        <span>
                          {x.since
                            ? `since ${new Date(x.since).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'Asia/Dhaka' })}`
                            : ''}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="lb-ready">
                      <b className="num">{x.ready.toLocaleString('en-IN')}</b>
                      <span className="lb-bar">
                        <i
                          style={{
                            width: `${(x.ready / lmax) * 100}%`,
                            background: 'var(--brand)',
                          }}
                        ></i>
                      </span>
                    </div>
                    <div className="small muted">orders taken to Ready to deliver</div>
                  </td>
                  <td className="n num">
                    <b>{tk(x.readyValue)}</b>
                  </td>
                  <td className="n num">{(x.cancelled + x.fake).toLocaleString('en-IN')}</td>
                  <td className="n num" style={{ color: 'var(--bad)', fontWeight: 600 }}>
                    {tk(x.cancelledValue)}
                  </td>
                  <td className="n">
                    <CancelRate v={x.cancelRate} />
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={7}>
                  <div className="empty">No history yet.</div>
                </td>
              </tr>
            )}
          </tbody>
          {L.length ? (
            <tfoot>
              <tr>
                <td></td>
                <td>
                  <b>Whole team</b>
                </td>
                <td>
                  <div className="lb-ready">
                    <b className="num">{lifeReady.toLocaleString('en-IN')}</b>
                    <span className="small muted">Ready to deliver</span>
                  </div>
                </td>
                <td className="n num">
                  <b>{tk(lifeSum((x) => x.readyValue))}</b>
                </td>
                <td className="n num">
                  <b>{lifeCx.toLocaleString('en-IN')}</b>
                </td>
                <td className="n num" style={{ color: 'var(--bad)' }}>
                  <b>{tk(lifeSum((x) => x.cancelledValue))}</b>
                </td>
                <td className="n">
                  <b>
                    {lifeReady + lifeCx ? Math.round((lifeCx / (lifeReady + lifeCx)) * 100) : 0}%
                  </b>
                </td>
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
    </>
  );
}
