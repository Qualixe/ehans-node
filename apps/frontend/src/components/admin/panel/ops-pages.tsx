'use client';

import {
  BLOCK_IMPORT_MAX,
  type BlockImportResult,
  type BlockedContactDto,
  type FraudCheckerPage,
  type FraudLookup,
  fraudRisk,
  LOGIN_LIMIT_BOUNDS,
  ORDER_STATUS_LABELS,
  parseBlockValue,
  type SecurityOverview,
  type SecuritySettings,
  type ShipmentsPage,
} from '@ehans/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type ReactNode, useRef, useState, useTransition } from 'react';
import {
  blockValue,
  blockValues,
  fraudLookup,
  runSecurityRules,
  saveSecurity,
  settlePayout,
  shipmentStatus,
  unblockValue,
} from '@/app/admin/(panel)/ops-actions';
import { syncCourier } from '@/app/admin/(panel)/orders/panel-actions';
import { Icon } from '../demo-icon';
import { Pager } from './dashboard-view';
import { COURIER_COLOR, CourierHistory, FRAUD_LEVEL, FraudSummary } from './order-modals';
import {
  ago,
  Avatar,
  clock,
  fmtPhone,
  PIcon,
  STATUS_PILL,
  tk,
  ToastProvider,
  useCopy,
  useToast,
} from './panel-ui';

/**
 * Page header actions. The title and subtitle live in the top bar (demo), so only the
 * optional action row is drawn here.
 */
export function Head({ children }: { title?: string; sub?: string; children?: ReactNode }) {
  return children ? (
    <div className="row wrap" style={{ justifyContent: 'flex-end', marginBottom: 14, gap: 10 }}>
      {children}
    </div>
  ) : null;
}

/** Demo .card.kpi */
export function Kpi({
  label,
  value,
  hint,
  color,
  icon,
  valueColor,
}: {
  label: ReactNode;
  value: string;
  hint: ReactNode;
  color: string;
  icon?: string;
  valueColor?: string;
}) {
  return (
    <div className="card kpi" style={{ ['--k' as string]: color }}>
      <div className="lbl">
        {icon ? <PIcon name={icon} /> : null}
        {label}
      </div>
      <div className="val num" style={valueColor ? { color: valueColor } : undefined}>
        {value}
      </div>
      <div className="hint">{hint}</div>
    </div>
  );
}

const Courier = ({ id, name }: { id: string; name: string }) => (
  <span className="clogo">
    <i style={{ background: COURIER_COLOR[id] ?? '#5E6470' }}></i>
    {name}
  </span>
);

function Pill({ status }: { status: keyof typeof ORDER_STATUS_LABELS }) {
  return (
    <span className={STATUS_PILL[status]}>
      <span className="dot"></span>
      {ORDER_STATUS_LABELS[status]}
    </span>
  );
}

// ---------------------------------------------------------------- Courier & COD

export function ShipmentsScreen({ data, manage }: { data: ShipmentsPage; manage: boolean }) {
  return (
    <ToastProvider>
      <Shipments data={data} manage={manage} />
    </ToastProvider>
  );
}

function Shipments({ data, manage }: { data: ShipmentsPage; manage: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const copy = useCopy();
  const [pending, start] = useTransition();
  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, msg: string) =>
    start(async () => {
      const r = await fn();
      toast(r.ok ? msg : (r.error ?? 'Failed'));
      if (r.ok) router.refresh();
    });

  return (
    <>
      <div className="kpis" style={{ gridTemplateColumns: 'repeat(4,minmax(0,1fr))' }}>
        {data.couriers.map((c) => (
          <Kpi
            key={c.id}
            label={<Courier id={c.id} name={c.name} />}
            value={tk(c.inTransitCod)}
            hint={`${c.inTransit} parcels in transit · ${c.delivered} delivered · ${c.returned} returned`}
            color={COURIER_COLOR[c.id] ?? '#5E6470'}
          />
        ))}
      </div>
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="m-head">
          <div className="grow">
            <h3 style={{ fontSize: 17 }}>Courier payouts to receive</h3>
            <div className="small muted">COD minus courier charge and 1% COD fee</div>
          </div>
        </div>
        <div className="list" style={{ padding: '0 16px 6px' }}>
          {data.payouts.length ? (
            data.payouts.map((p) => (
              <div key={p.courier} className="li">
                <span style={{ width: 90 }}>
                  <Courier id={p.courier} name={p.name} />
                </span>
                <span className="small muted" style={{ flex: 1 }}>
                  {p.parcels} delivered parcels not paid yet
                </span>
                <b className="num">{tk(p.net)}</b>
                {manage ? (
                  <button
                    type="button"
                    className="btn sm ok"
                    disabled={pending}
                    onClick={() =>
                      act(() => settlePayout(p.courier), `${tk(p.net)} added from ${p.name}`)
                    }
                  >
                    <Icon name="check" />
                    Mark received
                  </button>
                ) : null}
              </div>
            ))
          ) : (
            <div className="empty" style={{ padding: 16 }}>
              All delivered parcels are paid out.
            </div>
          )}
        </div>
      </div>
      <div className="card">
        <div className="tbl-wrap">
          <table className="simple" style={{ minWidth: 960 }}>
            <thead>
              <tr>
                <th>Order</th>
                <th>Customer</th>
                <th>Courier</th>
                <th>CN / tracking</th>
                <th>Booked</th>
                <th>COD</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {data.rows.length ? (
                data.rows.map((r) => (
                  <tr key={r.number}>
                    <td className="oid">#{r.number}</td>
                    <td>
                      <b>{r.customerName}</b>
                      <div className="small muted">
                        {r.district} · {fmtPhone(r.phone)}
                      </div>
                    </td>
                    <td>
                      <Courier id={r.courier} name={r.courierName} />
                    </td>
                    <td className="num">
                      <div className="row" style={{ gap: 4 }}>
                        <b>{r.consignmentId ?? '—'}</b>
                        {r.consignmentId ? (
                          <button
                            type="button"
                            className="ibtn sm"
                            aria-label="Copy"
                            onClick={() => copy(r.consignmentId!)}
                          >
                            <Icon name="copy" />
                          </button>
                        ) : null}
                      </div>
                      <div className="small muted">
                        {r.trackingUrl ? (
                          <a
                            href={r.trackingUrl}
                            target="_blank"
                            rel="noopener"
                            style={{ color: 'inherit' }}
                          >
                            {r.trackingCode ?? 'Track'}
                          </a>
                        ) : (
                          r.trackingCode
                        )}
                        {r.courierStatus ? ` · ${r.courierStatus.replace(/_/g, ' ')}` : ''}
                      </div>
                    </td>
                    <td className="small muted">{r.sentAt ? ago(r.sentAt) : '—'}</td>
                    <td className="num">
                      <b>{tk(r.cod)}</b>
                      {r.settled ? (
                        <div className="small" style={{ color: 'var(--ok)', fontWeight: 600 }}>
                          Paid out
                        </div>
                      ) : null}
                    </td>
                    <td>
                      <Pill status={r.status} />
                    </td>
                    <td>
                      {manage && r.status === 'shipped' ? (
                        <div className="acts">
                          <button
                            type="button"
                            className="btn sm ok"
                            disabled={pending}
                            onClick={() =>
                              act(
                                () => shipmentStatus(r.number, 'delivered'),
                                `#${r.number} → Delivered`,
                              )
                            }
                          >
                            <Icon name="check" />
                            Delivered
                          </button>
                          <button
                            type="button"
                            className="btn sm"
                            disabled={pending}
                            onClick={() =>
                              act(
                                () => shipmentStatus(r.number, 'returned'),
                                `#${r.number} → Return`,
                              )
                            }
                          >
                            <Icon name="undo" />
                            Returned
                          </button>
                          <button
                            type="button"
                            className="ibtn sm"
                            title="Ask the courier for the latest status"
                            disabled={pending}
                            onClick={() =>
                              act(async () => {
                                const s = await syncCourier(r.number);
                                return s.ok ? { ok: true } : { ok: false, error: s.error };
                              }, 'Courier status updated')
                            }
                          >
                            <Icon name="refresh" />
                          </button>
                        </div>
                      ) : null}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8}>
                    <div className="empty">
                      No parcels sent to a courier yet. Use “Assign courier” on an order.
                    </div>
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

// ---------------------------------------------------------------- Block list

export function BlockListScreen({ list, manage }: { list: BlockedContactDto[]; manage: boolean }) {
  return (
    <ToastProvider>
      <BlockList list={list} manage={manage} />
    </ToastProvider>
  );
}

/** Splits a CSV text into rows of cells (quoted cells may hold commas, quotes and line breaks). */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === ',' || c === ';' || c === '\t') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  row.push(cell);
  rows.push(row);
  return rows.filter((r) => r.some((x) => x.trim()));
}

/**
 * CSV rows → block entries. With a header row the "value" (or phone / ip / number) column and
 * the "reason" column are used; without one, every cell that is a number or IP is taken.
 */
function csvEntries(rows: string[][]): { value: string; reason: string | null }[] {
  const head = (rows[0] ?? []).map((h) => h.trim().toLowerCase());
  const valueCol = head.findIndex((h) =>
    ['value', 'phone', 'ip', 'number', 'mobile', 'phone number', 'ip address'].includes(h),
  );
  if (valueCol >= 0) {
    const reasonCol = head.indexOf('reason');
    return rows.slice(1).map((r) => ({
      value: r[valueCol] ?? '',
      reason: reasonCol >= 0 ? r[reasonCol]?.trim() || null : null,
    }));
  }
  return rows.flatMap((r) =>
    r.filter((c) => parseBlockValue(c)).map((value) => ({ value, reason: null })),
  );
}

const csvCell = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

function downloadCsv(list: BlockedContactDto[]) {
  const lines = [
    ['type', 'value', 'reason', 'blocked_at', 'blocked_by'],
    ...list.map((b) => [b.kind, b.value, b.reason ?? '', b.createdAt, b.createdBy ?? '']),
  ].map((r) => r.map(csvCell).join(','));
  const url = URL.createObjectURL(
    new Blob([`﻿${lines.join('\r\n')}\r\n`], { type: 'text/csv;charset=utf-8' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = `block-list-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function importMessage(r: BlockImportResult): string {
  const parts = [`${r.added} added`];
  if (r.alreadyBlocked) parts.push(`${r.alreadyBlocked} already blocked`);
  if (r.invalid)
    parts.push(
      `${r.invalid} not a number or IP (${r.invalidSample.join(', ')}${r.invalid > r.invalidSample.length ? ', …' : ''})`,
    );
  return parts.join(' · ');
}

function BlockList({ list, manage }: { list: BlockedContactDto[]; manage: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [value, setValue] = useState('');
  const [reason, setReason] = useState('');
  const [query, setQuery] = useState('');
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  // what the box holds right now: numbers, IPs and values that are neither
  const typed = value.split(/[\s,;]+/).filter(Boolean);
  const parsed = typed.map(parseBlockValue);
  const phones = parsed.filter((p) => p?.kind === 'phone').length;
  const ips = parsed.filter((p) => p?.kind === 'ip').length;
  const bad = typed.filter((_, i) => !parsed[i]);

  const send = (entries: { value: string; reason: string | null }[], after?: () => void) =>
    start(async () => {
      const r = await blockValues(entries);
      if (!r.ok) return toast(r.error);
      toast(importMessage(r.data));
      after?.();
      router.refresh();
    });

  const add = () => {
    if (!typed.length) return toast('Enter a phone number or IP');
    if (bad.length) return toast(`Not a phone number or IP: ${bad.slice(0, 3).join(', ')}`);
    if (typed.length > BLOCK_IMPORT_MAX) return toast(`Up to ${BLOCK_IMPORT_MAX} at a time`);
    send(
      typed.map((v) => ({ value: v, reason: reason.trim() || null })),
      () => {
        setValue('');
        setReason('');
      },
    );
  };

  const importFile = async (file: File) => {
    if (file.size > 2_000_000) return toast('That file is too big (2 MB at most)');
    const entries = csvEntries(parseCsv(await file.text())).filter((e) => e.value.trim());
    if (!entries.length) return toast('No phone numbers or IPs found in that file');
    if (entries.length > BLOCK_IMPORT_MAX)
      return toast(
        `That file has ${entries.length} rows; import up to ${BLOCK_IMPORT_MAX} at a time`,
      );
    send(entries);
  };

  const q = query.trim().toLowerCase();
  const qDigits = q.replace(/\D/g, '');
  const shown = q
    ? list.filter(
        (b) =>
          b.value.toLowerCase().includes(q) ||
          (qDigits.length >= 3 && b.value.includes(qDigits.replace(/^88(?=01)/, ''))) ||
          (b.reason ?? '').toLowerCase().includes(q),
      )
    : list;

  return (
    <div
      className="grid2"
      style={{ gridTemplateColumns: manage ? '1fr 340px' : '1fr', alignItems: 'start', gap: 16 }}
    >
      <div className="card">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 8,
            padding: 12,
            borderBottom: '1px solid var(--line)',
          }}
        >
          <input
            className="inp"
            style={{ flex: '1 1 200px', maxWidth: 320 }}
            placeholder="Search number, IP or reason"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <span className="small muted" style={{ marginRight: 'auto' }}>
            {list.filter((b) => b.kind === 'phone').length} numbers ·{' '}
            {list.filter((b) => b.kind === 'ip').length} IPs
          </span>
          {manage ? (
            <>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,.txt,text/csv,text/plain"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) void importFile(f);
                }}
              />
              <button
                type="button"
                className="btn sm"
                disabled={pending}
                onClick={() => fileRef.current?.click()}
                title="CSV with a value (phone or IP) column and an optional reason column, or just one number / IP per line"
              >
                <Icon name="upload" />
                {pending ? 'Importing…' : 'Import CSV'}
              </button>
            </>
          ) : null}
          <button
            type="button"
            className="btn sm"
            disabled={!list.length}
            onClick={() => downloadCsv(list)}
          >
            <Icon name="download" />
            Export CSV
          </button>
        </div>
        <div className="tbl-wrap">
          <table className="simple" style={{ minWidth: 600 }}>
            <thead>
              <tr>
                <th>Type</th>
                <th>Value</th>
                <th>Reason</th>
                <th>Blocked</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {shown.length ? (
                shown.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <span className={b.kind === 'phone' ? 'pill t-cancelled' : 'pill t-returned'}>
                        <Icon name={b.kind === 'phone' ? 'phone' : 'globe'} />
                        {b.kind === 'phone' ? 'Phone' : 'IP address'}
                      </span>
                    </td>
                    <td className="num">
                      <b>{b.kind === 'phone' ? fmtPhone(b.value) : b.value}</b>
                    </td>
                    <td className="small">{b.reason ?? '—'}</td>
                    <td className="small muted" title={clock(b.createdAt)}>
                      {ago(b.createdAt)}
                      {b.createdBy ? ` · ${b.createdBy}` : ''}
                    </td>
                    <td>
                      {manage ? (
                        <button
                          type="button"
                          className="btn sm"
                          disabled={pending}
                          onClick={() =>
                            start(async () => {
                              const r = await unblockValue(b.id);
                              toast(
                                r.ok
                                  ? `${b.kind === 'phone' ? fmtPhone(b.value) : b.value} unblocked`
                                  : r.error,
                              );
                              if (r.ok) router.refresh();
                            })
                          }
                        >
                          Unblock
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5}>
                    <div className="empty">
                      {list.length ? 'Nothing matches that search.' : 'Nobody is blocked.'}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      {manage ? (
        <div
          className="card"
          style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}
        >
          <h2 className="section-title">Add to block list</h2>
          <label className="fl">
            Phone numbers or IPs
            <textarea
              className="inp"
              rows={3}
              placeholder="01XXXXXXXXX, 103.112.4.20, 01YYYYYYYYY"
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </label>
          {typed.length ? (
            <p className="small muted" style={{ margin: '-6px 0 0' }}>
              {phones} number{phones === 1 ? '' : 's'} · {ips} IP{ips === 1 ? '' : 's'}
              {bad.length ? (
                <span style={{ color: 'var(--bad)' }}>
                  {' '}
                  · not valid: {bad.slice(0, 3).join(', ')}
                  {bad.length > 3 ? ', …' : ''}
                </span>
              ) : null}
            </p>
          ) : (
            <p className="small muted" style={{ margin: '-6px 0 0' }}>
              Separate several with commas, spaces or new lines.
            </p>
          )}
          <label className="fl">
            Reason
            <textarea
              className="inp"
              rows={2}
              maxLength={300}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <button type="button" className="btn primary" disabled={pending} onClick={add}>
            <Icon name="ban" />
            {typed.length > 1 ? `Block ${typed.length}` : 'Block'}
          </button>
          <p className="small muted" style={{ margin: 0 }}>
            Orders from a blocked number or IP are flagged red and can&apos;t be confirmed or sent
            to a courier.
          </p>
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------- Fraud checker

export function FraudCheckerScreen({ page, manage }: { page: FraudCheckerPage; manage: boolean }) {
  return (
    <ToastProvider>
      <FraudChecker page={page} manage={manage} />
    </ToastProvider>
  );
}

function FraudChecker({ page, manage }: { page: FraudCheckerPage; manage: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [phone, setPhone] = useState('');
  const [result, setResult] = useState<FraudLookup | null>(null);
  const [pending, start] = useTransition();
  const check = (p = phone, fresh = false) =>
    start(async () => {
      const clean = p.replace(/\D/g, '').replace(/^880/, '0').replace(/^88/, '');
      if (!/^01\d{9}$/.test(clean))
        return toast('Enter an 11-digit mobile number starting with 01');
      setPhone(clean);
      const r = await fraudLookup(clean, true, fresh);
      if (!r.ok) return toast(r.error);
      setResult(r.data);
      router.refresh();
    });

  return (
    <div className="pos" style={{ gridTemplateColumns: '1.2fr 1fr' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="card fc-hero">
          <h2 className="section-title" style={{ fontSize: 20 }}>
            Check any customer before you ship
          </h2>
          <p className="small muted" style={{ margin: '4px 0 12px' }}>
            Type a mobile number to see delivery and return history across Steadfast, Pathao, RedX
            and Paperfly.
          </p>
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              check();
            }}
          >
            <div className="search" style={{ minWidth: 0 }}>
              <Icon name="phone" />
              <input
                className="inp"
                inputMode="numeric"
                maxLength={14}
                placeholder="01XXXXXXXXX"
                value={phone}
                style={{ fontSize: 16, fontWeight: 700, paddingTop: 11, paddingBottom: 11 }}
                onChange={(e) => setPhone(e.target.value.replace(/[^\d+]/g, ''))}
              />
            </div>
            <button
              type="submit"
              className="btn primary"
              style={{ padding: '11px 18px' }}
              disabled={pending || !page.enabled}
            >
              <Icon name="shield" />
              {pending ? 'Checking…' : 'Check'}
            </button>
          </form>
          {!page.enabled ? (
            <div
              className="cust-hint"
              style={{ marginTop: 12, background: 'var(--warn-soft)', color: 'var(--warn)' }}
            >
              <Icon name="alert" />
              {page.off ? (
                <span>
                  The fraud checker is switched off: no numbers are looked up. Turn it on with the
                  switch above.
                </span>
              ) : (
                <span>
                  The fraud check is not set up: add the BD Courier key in{' '}
                  <Link href="/admin/settings/fraud">Settings → Fraud checker</Link>.
                </span>
              )}
            </div>
          ) : null}
          {page.recent.length ? (
            <div className="chips" style={{ margin: '12px 0 0' }}>
              <span className="small muted" style={{ alignSelf: 'center' }}>
                Recent:
              </span>
              {page.recent.slice(0, 6).map((p) => (
                <button key={p} type="button" className="chip" onClick={() => check(p)}>
                  {fmtPhone(p)}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {result ? (
          <div
            className="card"
            style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 16 }}
          >
            <div className="row wrap" style={{ gap: 20, alignItems: 'center' }}>
              {result.check ? (
                <FraudSummaryWithHead result={result} />
              ) : (
                <div className="row wrap">
                  <b style={{ fontFamily: 'var(--font-display)', fontSize: 20 }}>
                    {fmtPhone(result.phone)}
                  </b>
                  <span className="muted">No courier check yet.</span>
                </div>
              )}
            </div>
            {result.check?.couriers.length ? <CourierHistory check={result.check} /> : null}
            <div>
              <h4 className="section-title" style={{ fontSize: 14.5, marginBottom: 8 }}>
                With Ehans Mart
              </h4>
              {result.orders.length ? (
                <>
                  <div className="small muted" style={{ marginBottom: 8 }}>
                    {result.orders.length} orders in total
                  </div>
                  <div className="list">
                    {result.orders.map((o) => (
                      <div key={o.number} className="li">
                        <b className="oid" style={{ fontSize: 13 }}>
                          #{o.number}
                        </b>
                        <span className="small muted" style={{ flex: 1 }}>
                          {ago(o.createdAt)} · {tk(o.total)}
                        </span>
                        <span className={STATUS_PILL[o.status]}>
                          {ORDER_STATUS_LABELS[o.status]}
                        </span>
                        <Link className="btn sm" href={`/admin/orders?q=${o.number}`}>
                          <Icon name="edit" />
                          Edit
                        </Link>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="small muted">Never ordered from us before.</div>
              )}
            </div>
            <div className="row">
              {page.enabled ? (
                <button
                  type="button"
                  className="btn ghost"
                  disabled={pending}
                  onClick={() => check(result.phone, true)}
                >
                  <Icon name="refresh" />
                  Check again
                </button>
              ) : null}
              {manage && !result.blocked ? (
                <button
                  type="button"
                  className="btn danger"
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      const r = await blockValue(
                        'phone',
                        result.phone,
                        'Blocked from fraud checker',
                      );
                      toast(r.ok ? `${fmtPhone(result.phone)} blocked` : r.error);
                      if (r.ok) setResult({ ...result, blocked: true });
                    })
                  }
                >
                  <Icon name="ban" />
                  Block this number
                </button>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="card empty">
            <Icon name="shield" />
            <br />
            Results show here.
          </div>
        )}
      </div>

      <div className="card">
        <div className="m-head">
          <div className="grow">
            <h3 style={{ fontSize: 17 }}>Orders waiting to confirm</h3>
            <div className="small muted">{page.waiting.length} new or on hold</div>
          </div>
          <button
            type="button"
            className="btn sm primary"
            disabled={pending || !page.enabled}
            onClick={() =>
              start(async () => {
                const todo = page.waiting.filter((w) => !w.check);
                let risky = 0;
                for (const w of todo) {
                  const r = await fraudLookup(w.phone, true, false);
                  if (r.ok && r.data.check && fraudRisk(r.data.check) === 'risky') risky++;
                }
                toast(
                  todo.length
                    ? `${todo.length} orders checked · ${risky} risky`
                    : 'All are already checked',
                );
                router.refresh();
              })
            }
          >
            <Icon name="shield" />
            Check all
          </button>
        </div>
        <div className="list" style={{ padding: '0 16px 8px' }}>
          {page.waiting.length ? (
            page.waiting.map((w) => {
              const lv = w.check ? fraudRisk(w.check) : null;
              return (
                <div key={w.number} className="li">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <button type="button" className="cname-link" onClick={() => check(w.phone)}>
                      {w.customerName}
                    </button>
                    <div className="small muted num">
                      #{w.number} · {fmtPhone(w.phone)}
                    </div>
                  </div>
                  {lv ? (
                    <span
                      className="pill"
                      style={{ background: FRAUD_LEVEL[lv].bg, color: FRAUD_LEVEL[lv].c }}
                    >
                      {w.check!.successRatio === null ? 'New' : `${w.check!.successRatio}%`} ·{' '}
                      {lv === 'safe'
                        ? 'Safe'
                        : lv === 'risky'
                          ? 'Risky'
                          : lv === 'watch'
                            ? 'Medium'
                            : 'No history'}
                    </span>
                  ) : (
                    <button type="button" className="btn sm" onClick={() => check(w.phone)}>
                      Check
                    </button>
                  )}
                </div>
              );
            })
          ) : (
            <div className="empty">Nothing waiting.</div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Fraud checker result header: ring, then phone line + totals + verdict (demo fraudPanel). */
function FraudSummaryWithHead({ result }: { result: FraudLookup }) {
  return (
    <FraudSummary
      check={result.check!}
      head={
        <div className="row wrap">
          <b style={{ fontFamily: 'var(--font-display)', fontSize: 20 }}>
            {fmtPhone(result.phone)}
          </b>
          {result.name ? <span className="muted">{result.name}</span> : null}
          {result.blocked ? (
            <span className="tag blocked">
              <Icon name="ban" />
              Blocked
            </span>
          ) : null}
          <a className="ibtn sm call" href={`tel:+88${result.phone}`} title="Call">
            <Icon name="phone" />
          </a>
          <a
            className="ibtn sm wa"
            href={`https://wa.me/88${result.phone}`}
            target="_blank"
            rel="noopener"
            title="WhatsApp"
          >
            <Icon name="wa" />
          </a>
        </div>
      }
    />
  );
}

// ---------------------------------------------------------------- Fraud & security

const within = (v: number, b: { min: number; max: number }) => Math.min(b.max, Math.max(b.min, v));
/** Sign-in limits kept inside what the API accepts. */
const loginBounds = (s: SecuritySettings) => ({
  loginMaxAttempts: within(s.loginMaxAttempts, LOGIN_LIMIT_BOUNDS.maxAttempts),
  loginLockMinutes: within(s.loginLockMinutes, LOGIN_LIMIT_BOUNDS.lockMinutes),
  loginIpMax: within(s.loginIpMax, LOGIN_LIMIT_BOUNDS.ipMax),
});

export function SecurityScreen({ data, manage }: { data: SecurityOverview; manage: boolean }) {
  return (
    <ToastProvider>
      <Security data={data} manage={manage} />
    </ToastProvider>
  );
}

const LOGINS_PER_PAGE = 6;

/** A setting's name with its help line under it, or (tip) behind an "i" shown on hover. */
function RuleLabel({ label, hint, tip }: { label: string; hint: string; tip: boolean }) {
  if (!tip)
    return (
      <div>
        <b>{label}</b>
        <div className="small muted">{hint}</div>
      </div>
    );
  return (
    <div className="row" style={{ gap: 6, minWidth: 0 }}>
      <b>{label}</b>
      <span className="tip-i" title={hint} aria-label={hint} role="img">
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <path
            d="M8 7.2v4M8 4.8v.1"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      </span>
    </div>
  );
}

function Security({ data, manage }: { data: SecurityOverview; manage: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [s, setS] = useState<SecuritySettings>(data.settings);
  const [loginPage, setLoginPage] = useState(0);
  const [pending, start] = useTransition();
  const num = (v: string) => Math.max(0, Math.floor(Number(v.replace(/\D/g, '')) || 0));
  // the demo saves each rule as soon as it changes
  const save = (next: SecuritySettings) =>
    start(async () => {
      const r = await saveSecurity({ ...next, dupWindowHours: Math.max(1, next.dupWindowHours) });
      toast(r.ok ? 'Rule saved' : r.error);
      if (r.ok) router.refresh();
    });
  const toggleRule = (
    k: 'advanceRisky' | 'autoCheck' | 'otp' | 'twoFactorStaff',
    label: string,
    hint: string,
    tip = false,
  ) => (
    <label className="tg-row">
      <RuleLabel label={label} hint={hint} tip={tip} />
      <span className="tg">
        <input
          type="checkbox"
          disabled={!manage || pending}
          checked={s[k]}
          onChange={(e) => {
            const next = { ...s, [k]: e.target.checked };
            setS(next);
            save(next);
          }}
        />
        <span></span>
      </span>
    </label>
  );
  const numberRule = (
    k:
      | 'autoHoldBelow'
      | 'maxPerDay'
      | 'dupWindowHours'
      | 'advanceAmount'
      | 'otpAbove'
      | 'loginMaxAttempts'
      | 'loginLockMinutes'
      | 'loginIpMax',
    label: string,
    hint: string,
    suffix: string,
    tip = false,
  ) => (
    <label className="tg-row">
      <RuleLabel label={label} hint={hint} tip={tip} />
      <span className="row" style={{ gap: 6 }}>
        <input
          className="inp num"
          style={{ width: tip ? 60 : 80, textAlign: 'right' }}
          inputMode="numeric"
          disabled={!manage}
          value={s[k]}
          onChange={(e) => setS({ ...s, [k]: num(e.target.value) })}
          onBlur={() => {
            if (s[k] === data.settings[k]) return;
            // sign-in limits: kept inside the bounds the API accepts
            const next = { ...s, ...loginBounds(s) };
            setS(next);
            save(next);
          }}
        />
        <span className="small muted">{suffix}</span>
      </span>
    </label>
  );
  return (
    <>
      <div className="kpis" style={{ gridTemplateColumns: 'repeat(4,minmax(0,1fr))' }}>
        <Kpi
          label="Blocked"
          icon="ban"
          value={String(data.blockedPhones + data.blockedIps)}
          hint={`${data.blockedPhones} numbers · ${data.blockedIps} IPs`}
          color="var(--bad)"
        />
        <Kpi
          label="Risky open orders"
          icon="alert"
          value={String(data.riskyOpen)}
          hint={s.autoHoldBelow ? `Below ${s.autoHoldBelow}% courier success` : 'Hold rule is off'}
          color="var(--warn)"
        />
        <Kpi
          label="Duplicate window"
          icon="dup"
          value={`${s.dupWindowHours} h`}
          hint="Same phone or IP is flagged"
          color="var(--info)"
        />
        <Kpi
          label="Failed logins"
          icon="shield"
          value={String(data.failedLogins48h)}
          hint="Last 48 hours"
          color={data.failedLogins48h ? 'var(--bad)' : 'var(--ok)'}
        />
      </div>
      <div className="dgrid" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <div className="card" style={{ padding: 16 }}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h2 className="section-title">Order protection rules</h2>
            {manage ? (
              <button
                type="button"
                className="btn sm primary"
                disabled={pending || !data.settings.autoHoldBelow}
                title={data.settings.autoHoldBelow ? undefined : 'Set a hold % first'}
                onClick={() =>
                  start(async () => {
                    const r = await runSecurityRules();
                    toast(
                      r.ok
                        ? r.data.held
                          ? `${r.data.held} risky orders put on hold`
                          : `No new orders below ${data.settings.autoHoldBelow}%`
                        : r.error,
                    );
                    if (r.ok) router.refresh();
                  })
                }
              >
                <Icon name="shield" />
                Run on open orders
              </button>
            ) : null}
          </div>
          <div className="tg-list">
            {numberRule(
              'autoHoldBelow',
              'Put risky orders on hold',
              'Hold new orders when courier success is below (0 = off)',
              '%',
            )}
            {numberRule(
              'maxPerDay',
              'Orders per number per day',
              'More than this is blocked at checkout (0 = no limit)',
              'max',
            )}
            {numberRule(
              'dupWindowHours',
              'Duplicate order window',
              'Flag same phone or IP within',
              'hours',
            )}
            {toggleRule(
              'advanceRisky',
              'Ask advance from risky customers',
              s.autoHoldBelow
                ? `Numbers below ${s.autoHoldBelow}% must pay the advance by bKash / Nagad at checkout`
                : 'Uses the hold % above: set it first',
            )}
            {numberRule(
              'advanceAmount',
              'Advance amount',
              'Paid online before the order is placed (0 = the delivery charge)',
              '৳',
            )}
            {toggleRule(
              'autoCheck',
              'Check new orders automatically',
              'Runs the courier check as soon as an order arrives',
            )}
            {toggleRule(
              'otp',
              'OTP check on checkout',
              data.smsReady
                ? 'Customer verifies the phone number by SMS code (1 SMS per order)'
                : 'Needs the SMS gateway connected (Marketing → SMS gateway)',
            )}
            {numberRule(
              'otpAbove',
              'OTP for big orders',
              !data.smsReady
                ? 'Needs the SMS gateway connected (Marketing → SMS gateway)'
                : s.otp
                  ? 'Every order is verified now (OTP check is on above)'
                  : 'Ask for the SMS code when this order plus the number’s open orders reach (0 = off)',
              '৳',
            )}
            <label className="tg-row">
              <div>
                <b>Bangladesh numbers only</b>
                <div className="small muted">
                  Always on: 11-digit numbers starting with 01 at checkout
                </div>
              </div>
              <span className="tg">
                <input type="checkbox" checked disabled readOnly />
                <span></span>
              </span>
            </label>
          </div>
        </div>
        <div className="card" style={{ padding: 16 }}>
          <h2 className="section-title">Admin security</h2>
          <div className="tg-list tg-grid">
            {toggleRule(
              'twoFactorStaff',
              'Two-step login for staff',
              'Code from an authenticator app after the password; staff set it up at their next sign-in. Your own two-step login is in My account.',
              true,
            )}
            {numberRule(
              'loginMaxAttempts',
              'Wrong passwords before lock',
              `Per staff email or customer mobile number (${LOGIN_LIMIT_BOUNDS.maxAttempts.min}–${LOGIN_LIMIT_BOUNDS.maxAttempts.max}). Applies to the admin and the shop's customer sign-in; a right password clears that account's count.`,
              'tries',
              true,
            )}
            {numberRule(
              'loginLockMinutes',
              'Lock for',
              `The account waits this long before it can try again (${LOGIN_LIMIT_BOUNDS.lockMinutes.min}–${LOGIN_LIMIT_BOUNDS.lockMinutes.max})`,
              'min',
              true,
            )}
            {numberRule(
              'loginIpMax',
              'Wrong passwords per network',
              'One IP guessing many accounts is locked too (0 = off)',
              'tries',
              true,
            )}
          </div>
          <h3
            className="small muted"
            style={{ margin: '14px 0 6px', textTransform: 'uppercase', letterSpacing: '.08em' }}
          >
            Login history
          </h3>
          <div className="list">
            {data.logins.length ? (
              data.logins
                .slice(loginPage * LOGINS_PER_PAGE, (loginPage + 1) * LOGINS_PER_PAGE)
                .map((l, i) => (
                  <div key={i} className="li">
                    {l.name ? (
                      <Avatar name={l.name} src={l.avatar} size={30} />
                    ) : (
                      <span className="avatar" style={{ background: 'var(--bad)', color: '#fff' }}>
                        ?
                      </span>
                    )}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <b className="small">{l.name ?? l.email}</b>{' '}
                      <span className="small muted" title={l.userAgent ?? ''}>
                        {browserOf(l.userAgent)}
                      </span>
                      <div className="small muted num">{l.ipAddress ?? 'unknown IP'}</div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span className={l.success ? 'pill t-confirmed' : 'pill t-cancelled'}>
                        {l.success ? 'Success' : 'Failed'}
                      </span>
                      <div className="small muted" title={clock(l.createdAt)}>
                        {ago(l.createdAt)}
                      </div>
                    </div>
                    {!l.success && l.ipAddress && manage ? (
                      <button
                        type="button"
                        className="ibtn sm red"
                        title="Block this IP"
                        onClick={() =>
                          start(async () => {
                            const r = await blockValue('ip', l.ipAddress!, 'Failed admin login');
                            toast(r.ok ? `${l.ipAddress} blocked` : r.error);
                            if (r.ok) router.refresh();
                          })
                        }
                      >
                        <Icon name="ban" />
                      </button>
                    ) : null}
                  </div>
                ))
            ) : (
              <div className="empty">No sign-ins recorded yet.</div>
            )}
          </div>
          <Pager
            n={data.logins.length}
            per={LOGINS_PER_PAGE}
            page={loginPage}
            setPage={setLoginPage}
          />
        </div>
      </div>
      <div
        className="card mk-card"
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
      >
        <div>
          <h3>Staff roles &amp; page access</h3>
          <div className="small muted">
            Moved to its own page: who can open what, and what each role may do.
          </div>
        </div>
        <Link className="btn" href="/admin/staff/roles">
          <Icon name="lock" />
          Open Roles &amp; access
        </Link>
      </div>
    </>
  );
}

/** "Chrome · Windows" from a user agent. */
function browserOf(ua: string | null): string {
  if (!ua) return '';
  const b = /Edg\//.test(ua)
    ? 'Edge'
    : /Firefox\//.test(ua)
      ? 'Firefox'
      : /Chrome\//.test(ua)
        ? 'Chrome'
        : /Safari\//.test(ua)
          ? 'Safari'
          : 'Browser';
  const os = /Android/.test(ua)
    ? 'Android'
    : /iPhone|iPad/.test(ua)
      ? 'iOS'
      : /Windows/.test(ua)
        ? 'Windows'
        : /Mac OS/.test(ua)
          ? 'macOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : '';
  return os ? `${b} · ${os}` : b;
}
