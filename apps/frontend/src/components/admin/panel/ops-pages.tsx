'use client';

import {
  type ActivityType,
  BLOCK_IMPORT_MAX,
  type BlockImportResult,
  type BlockedContactDto,
  type FraudCheckerPage,
  type FraudLookup,
  fraudRisk,
  ORDER_STATUS_LABELS,
  parseBlockValue,
  type SecurityOverview,
  type SecuritySettings,
  type ShipmentsPage,
  type TeamPage,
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
import { type DemoIconName, Icon } from '../demo-icon';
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
              <span>
                The fraud check is not set up: add the BD Courier key in{' '}
                <Link href="/admin/settings/fraud">Settings → Fraud checker</Link>.
              </span>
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

export function SecurityScreen({ data, manage }: { data: SecurityOverview; manage: boolean }) {
  return (
    <ToastProvider>
      <Security data={data} manage={manage} />
    </ToastProvider>
  );
}

function Security({ data, manage }: { data: SecurityOverview; manage: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [s, setS] = useState<SecuritySettings>(data.settings);
  const [pending, start] = useTransition();
  const num = (v: string) => Math.max(0, Math.floor(Number(v.replace(/\D/g, '')) || 0));
  // the demo saves each rule as soon as it changes
  const save = (next: SecuritySettings) =>
    start(async () => {
      const r = await saveSecurity({ ...next, dupWindowHours: Math.max(1, next.dupWindowHours) });
      toast(r.ok ? 'Rule saved' : r.error);
      if (r.ok) router.refresh();
    });
  const numberRule = (
    k: 'autoHoldBelow' | 'maxPerDay' | 'dupWindowHours',
    label: string,
    hint: string,
    suffix: string,
  ) => (
    <label className="tg-row">
      <div>
        <b>{label}</b>
        <div className="small muted">{hint}</div>
      </div>
      <span className="row" style={{ gap: 6 }}>
        <input
          className="inp num"
          style={{ width: 80, textAlign: 'right' }}
          inputMode="numeric"
          disabled={!manage}
          value={s[k]}
          onChange={(e) => setS({ ...s, [k]: num(e.target.value) })}
          onBlur={() => s[k] !== data.settings[k] && save(s)}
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
            <label className="tg-row">
              <div>
                <b>Check new orders automatically</b>
                <div className="small muted">
                  Runs the courier check as soon as an order arrives
                </div>
              </div>
              <span className="tg">
                <input
                  type="checkbox"
                  disabled={!manage}
                  checked={s.autoCheck}
                  onChange={(e) => {
                    const next = { ...s, autoCheck: e.target.checked };
                    setS(next);
                    save(next);
                  }}
                />
                <span></span>
              </span>
            </label>
          </div>
        </div>
        <div className="card" style={{ padding: 16 }}>
          <h2 className="section-title">Admin security</h2>
          <h3
            className="small muted"
            style={{ margin: '14px 0 6px', textTransform: 'uppercase', letterSpacing: '.08em' }}
          >
            Login history
          </h3>
          <div className="list">
            {data.logins.length ? (
              data.logins.map((l, i) => (
                <div key={i} className="li">
                  {l.name ? (
                    <Avatar name={l.name} size={30} />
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
        </div>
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

// ---------------------------------------------------------------- Team activity

const TYPES: Record<ActivityType, [string, DemoIconName]> = {
  order: ['Orders', 'bag'],
  status: ['Status', 'check'],
  courier: ['Courier', 'truck'],
  note: ['Notes', 'note'],
  edit: ['Edits', 'edit'],
  assign: ['Assign', 'users'],
  block: ['Block', 'ban'],
};
const PERSON_COLOURS = ['#2F7DD1', '#7A55D6', '#13A39A', '#D98A1F', '#E3125A', '#22865A'];

export function TeamScreen({ data }: { data: TeamPage }) {
  const [who, setWho] = useState('all');
  const [type, setType] = useState<ActivityType | 'all'>('all');
  const list = data.events.filter(
    (e) => (who === 'all' || e.who === who) && (type === 'all' || e.type === type),
  );
  const hmax = Math.max(1, ...data.hours);
  const maxConf = Math.max(1, ...data.people.map((p) => p.confirmed));
  return (
    <>
      <div className="team-grid">
        {data.people.map((p) => (
          <button
            key={p.id}
            type="button"
            className={who === p.name ? 'card member on' : 'card member'}
            onClick={() => setWho(who === p.name ? 'all' : p.name)}
          >
            <div className="row">
              <Avatar name={p.name} size={40} />
              <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                <b style={{ fontSize: 15 }}>{p.name}</b>
                <div className="small muted">{p.role}</div>
              </div>
              <span className={p.online ? 'online on' : 'online'}>
                {p.online ? 'Online' : 'Offline'}
              </span>
            </div>
            <div className="mstats m5">
              {(
                [
                  ['Confirm', p.confirmed],
                  ['Ready', p.ready],
                  ['Cancel', p.cancelled],
                  ['Fake', p.fake],
                  ['Block', p.blocked],
                ] as const
              ).map(([l, v]) => (
                <div key={l}>
                  <b className="num">{v}</b>
                  <span>{l}</span>
                </div>
              ))}
            </div>
            <div className="small muted" style={{ textAlign: 'left' }}>
              {p.avgConfirmMinutes !== null
                ? `Confirms in about ${p.avgConfirmMinutes >= 60 ? `${Math.floor(p.avgConfirmMinutes / 60)} h ${p.avgConfirmMinutes % 60} m` : `${p.avgConfirmMinutes} min`} · `
                : ''}
              {p.lastActive ? `Last active ${ago(p.lastActive)}` : 'No activity yet'}
            </div>
          </button>
        ))}
      </div>
      <div className="dgrid" style={{ gridTemplateColumns: '1fr 360px' }}>
        <div className="card">
          <div className="m-head" style={{ flexWrap: 'wrap' }}>
            <div className="grow">
              <h3 style={{ fontSize: 17 }}>Activity log</h3>
              <div className="small muted">
                {who === 'all' ? 'Everyone' : who} · {list.length} events
              </div>
            </div>
            <div className="chips" style={{ margin: 0 }}>
              <button
                type="button"
                className={type === 'all' ? 'chip on' : 'chip'}
                onClick={() => setType('all')}
              >
                All
              </button>
              {(Object.keys(TYPES) as ActivityType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={type === t ? 'chip on' : 'chip'}
                  onClick={() => setType(t)}
                >
                  {TYPES[t][0]}
                </button>
              ))}
              {who !== 'all' ? (
                <button type="button" className="chip" onClick={() => setWho('all')}>
                  <Icon name="x" />
                  {who}
                </button>
              ) : null}
            </div>
          </div>
          <div className="feed">
            {list.slice(0, 60).map((e, i) => (
              <div key={i} className="ev">
                <Avatar name={e.who} size={30} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div>
                    <b>{e.who}</b>{' '}
                    <span className="ev-t">
                      <Icon name={TYPES[e.type][1]} />
                    </span>{' '}
                    {e.text}
                    {e.orderNumber ? (
                      <>
                        {' · '}
                        <Link
                          href={`/admin/orders?q=${e.orderNumber}`}
                          className="cname-link small"
                          style={{ fontSize: 12.5 }}
                        >
                          #{e.orderNumber} {e.customerName}
                        </Link>
                      </>
                    ) : null}
                  </div>
                  <div className="small muted">{ago(e.at)}</div>
                </div>
              </div>
            ))}
            {!list.length ? <div className="empty">No activity for this filter.</div> : null}
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card chart-card">
            <h2 className="section-title">Confirmed orders by agent</h2>
            <p className="small muted" style={{ margin: '2px 0 0' }}>
              Only Confirm, Ready, Cancel, Fake and Block count. Sending to courier does not.
            </p>
            <div className="list" style={{ marginTop: 8 }}>
              {[...data.people]
                .sort((a, b) => b.confirmed - a.confirmed)
                .map((p, i) => (
                  <div key={p.id} className="li">
                    <Avatar name={p.name} size={28} />
                    <div style={{ flex: 1 }}>
                      <div className="row" style={{ justifyContent: 'space-between' }}>
                        <b className="small">
                          {i === 0 && p.confirmed ? '🏆 ' : ''}
                          {p.name}
                        </b>
                        <span className="small num">
                          <b>{p.confirmed}</b> / {p.handled}
                        </span>
                      </div>
                      <div className="bar" style={{ marginTop: 5 }}>
                        <i
                          style={{
                            width: `${(p.confirmed / maxConf) * 100}%`,
                            background: PERSON_COLOURS[i % PERSON_COLOURS.length],
                          }}
                        ></i>
                      </div>
                    </div>
                  </div>
                ))}
            </div>
          </div>
          <div className="card chart-card">
            <h2 className="section-title">Team activity today by hour</h2>
            <svg viewBox="0 0 320 110" width="100%" role="img" aria-label="Actions per hour today">
              {data.hours.map((v, h) => (
                <rect
                  key={h}
                  x={h * 13.3 + 2}
                  y={90 - (v / hmax) * 78}
                  width={10}
                  height={Math.max(1, (v / hmax) * 78)}
                  rx={2}
                  fill={v ? 'var(--brand)' : 'var(--line)'}
                >
                  <title>
                    {h}:00 · {v} actions
                  </title>
                </rect>
              ))}
              {[0, 6, 12, 18, 23].map((h) => (
                <text
                  key={h}
                  x={h * 13.3 + 7}
                  y={106}
                  textAnchor="middle"
                  fontSize={10}
                  fill="var(--muted)"
                >
                  {h === 0 ? '12a' : h < 12 ? `${h}a` : h === 12 ? '12p' : `${h - 12}p`}
                </text>
              ))}
            </svg>
          </div>
        </div>
      </div>
    </>
  );
}

export { ORDER_STATUS_LABELS };
