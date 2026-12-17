'use client';

import Link from 'next/link';
import {
  advanceMessage,
  type FraudCheckDto,
  fraudRisk,
  ORDER_STATUS_LABELS,
  type PanelOrderDetail,
  type PanelOrderRow,
  type PanelSettings,
  type CourierChoice,
  COURIERS_WITH_WEIGHT,
} from '@ehans/shared';
import { type ReactNode, useEffect, useState, useTransition } from 'react';
import {
  addPanelNote,
  blockFromOrder,
  bookCourier,
  bookCourierBulk,
  cancelDuplicate,
  getPanelOrder,
  keepDuplicate,
  pathaoOptions,
} from '@/app/admin/(panel)/orders/panel-actions';
import { runFraudCheck } from '@/app/admin/(panel)/orders/actions';
import { Icon } from '../demo-icon';
import { clock, fmtPhone, Modal, STATUS_PILL, tk, useCopy, useToast } from './panel-ui';

type Done = () => void;

const OPEN = ['pending', 'confirmed', 'no_answer', 'follow_up', 'ready'];

/** Courier brand colours (demo COURIERS), by id or display name. */
export const COURIER_COLOR: Record<string, string> = {
  steadfast: '#0E9F6E',
  pathao: '#E5322D',
  carrybee: '#F2A900',
  redx: '#C8102E',
  paperfly: '#1C6FD1',
};
const courierColor = (name: string) => COURIER_COLOR[name.toLowerCase()] ?? '#5E6470';

function Pill({ status }: { status: PanelOrderRow['status'] }) {
  return <span className={STATUS_PILL[status]}>{ORDER_STATUS_LABELS[status]}</span>;
}

// ---------------------------------------------------------------- notes

const NOTE_PRESETS: [string, string[]][] = [
  ['Call', ['২ বার কল দেওয়া হয়েছে', '৪ বার কল দেওয়া হয়েছে', 'ফোন বন্ধ', 'নাম্বার ব্যস্ত', 'ভুল নাম্বার']],
  [
    'Customer',
    [
      'পরে জানাতে চেয়েছেন',
      'পরিবারের সাথে কথা বলে জানাবে',
      'কাস্টমার আপডেট জানাবে',
      'সন্ধ্যার পরে কল দিতে বলছে',
      'অর্ডার করেনি বলছে',
      'কাস্টমার দাম কম বলে',
    ],
  ],
  [
    'Payment',
    [
      'ডেলিভারি চার্জ অ্যাডভান্স দিবে না বলেছে',
      'অ্যাডভান্স চাওয়া হয়েছে',
      'ডিসকাউন্ট চেয়েছে, দেইনি বলে ক্যান্সেল হয়েছে',
    ],
  ],
];

export function NotesModal({
  order,
  panel,
  onClose,
  onSaved,
}: {
  order: PanelOrderRow;
  panel: PanelSettings;
  onClose: Done;
  onSaved: Done;
}) {
  const toast = useToast();
  const [detail, setDetail] = useState<PanelOrderDetail | null>(null);
  const [text, setText] = useState('');
  const [pending, start] = useTransition();
  useEffect(() => {
    void getPanelOrder(order.number).then((r) => r.ok && setDetail(r.data));
  }, [order.number]);
  const groups: [string, string[]][] = panel.quickNotes.length
    ? [['Saved', panel.quickNotes], ...NOTE_PRESETS]
    : NOTE_PRESETS;
  const add = (v: string) =>
    setText((t) => (t.includes(v) ? t : t.trim() ? `${t.trim()} · ${v}` : v));
  const save = () => {
    if (!text.trim()) return toast('Write a note first');
    start(async () => {
      const r = await addPanelNote(order.number, text);
      if (!r.ok) return toast(r.error);
      toast('Note saved');
      onSaved();
    });
  };
  return (
    <Modal
      title={`Notes · #${order.number}`}
      subtitle={order.customerName}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
          <button type="button" className="btn primary" disabled={pending} onClick={save}>
            <Icon name="check" />
            Save note
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="timeline">
          {detail === null ? (
            <span className="muted small">Loading…</span>
          ) : detail.noteList.length ? (
            [...detail.noteList].reverse().map((n, i) => (
              <div key={i}>
                <i></i>
                <span>
                  {n.body}
                  <br />
                  <span className="muted small">
                    {n.author} · {clock(n.at)}
                  </span>
                </span>
              </div>
            ))
          ) : (
            <span className="muted small">No notes yet.</span>
          )}
        </div>
        <div className="presets">
          {groups.map(([group, list]) => (
            <div key={group} className="pre-g">
              <span className="pre-l">{group}</span>
              <div className="chips" style={{ margin: 0 }}>
                {list.map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={text.includes(t) ? 'chip on' : 'chip'}
                    onClick={() => add(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <p className="small muted" style={{ margin: 0 }}>
            Tap one or more to add them. Edit your own quick notes in Settings.
          </p>
        </div>
        <label className="fl">
          New note
          <textarea
            className="inp"
            rows={3}
            maxLength={2000}
            placeholder="Write what the team should know"
            value={text}
            autoFocus
            onChange={(e) => setText(e.target.value)}
          />
        </label>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- duplicates

export function DuplicatesModal({
  order,
  rows,
  onClose,
  onChanged,
  onShowAll,
}: {
  order: PanelOrderRow;
  rows: PanelOrderRow[];
  onClose: Done;
  onChanged: Done;
  onShowAll: (phone: string) => void;
}) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const [detail, setDetail] = useState<PanelOrderDetail | null>(null);
  useEffect(() => {
    void getPanelOrder(order.number).then((r) => r.ok && setDetail(r.data));
  }, [order.number]);
  const group = [order, ...rows.filter((r) => order.duplicates.includes(r.number))].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt),
  );
  const missing = order.duplicates.filter((n) => !group.some((g) => g.number === n));
  const why = (x: PanelOrderRow) =>
    x.phone === order.phone && x.ipAddress && x.ipAddress === order.ipAddress
      ? 'Same phone + IP'
      : x.phone === order.phone
        ? 'Same phone'
        : 'Same IP';
  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, msg: string) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) return toast(r.error ?? 'Failed');
      toast(msg);
      onChanged();
    });
  const previous = (detail?.previousOrders ?? []).filter(
    (p) => !group.some((g) => g.number === p.number),
  );
  const delivered = previous.filter(
    (p) => p.status === 'delivered' || p.status === 'partial',
  ).length;
  const returned = previous.filter((p) => p.status === 'returned').length;

  return (
    <Modal
      size="mid"
      title={`Duplicate orders · ${group.length + missing.length}`}
      subtitle={`${order.customerName} · ${fmtPhone(order.phone)} · within 72 h`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn ghost" onClick={() => onShowAll(order.phone)}>
            <Icon name="search" />
            Show in order list
          </button>
          <span style={{ flex: 1 }}></span>
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {group.map((x, i) => (
          <div key={x.number} className={x.number === order.number ? 'dup-card cur' : 'dup-card'}>
            <div className="dup-h">
              <span className="oid">#{x.number}</span>
              {i === 0 ? (
                <span className="tag" style={{ background: 'var(--ok-soft)', color: 'var(--ok)' }}>
                  First
                </span>
              ) : null}
              {x.number === order.number ? (
                <span className="tag src">This order</span>
              ) : (
                <span className="tag dup" style={{ cursor: 'default' }}>
                  {why(x)}
                </span>
              )}
              <span
                className="small muted"
                style={{ marginLeft: 'auto' }}
                title={clock(x.createdAt)}
              >
                {clock(x.createdAt)}
              </span>
              <Pill status={x.status} />
            </div>
            <div className="dup-b">
              <div>
                <b>{x.customerName}</b>
                <div className="small muted">
                  {fmtPhone(x.phone)} · {x.address}, {x.district}
                </div>
                <div className="small muted">
                  {x.source} · IP {x.ipAddress ?? '—'}
                </div>
                {x.courier ? (
                  <div className="small" style={{ marginTop: 3 }}>
                    <span className="clogo">
                      <i style={{ background: courierColor(x.courier.service) }}></i>
                      {x.courier.name}
                    </span>{' '}
                    <span className="muted num">CN {x.courier.consignmentId}</span>
                  </div>
                ) : null}
              </div>
              <div className="items" style={{ flex: 1 }}>
                {x.items.map((it, k) => (
                  <div key={k} className="it">
                    <div className="thumb" style={{ width: 28, height: 28 }}>
                      {it.image ? <img src={it.image} alt="" /> : null}
                    </div>
                    <div className="nm">
                      {it.name}
                      <div className="small muted">
                        {it.quantity} × {tk(it.unitPrice)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div style={{ textAlign: 'right', minWidth: 90 }}>
                <b className="amt num">{tk(x.total)}</b>
              </div>
            </div>
            <div className="dup-a">
              <button
                type="button"
                className="btn sm"
                disabled={pending}
                onClick={() => act(() => keepDuplicate(x.number), `Kept #${x.number}`)}
              >
                <Icon name="check" />
                Keep this, cancel others
              </button>
              {OPEN.includes(x.status) ? (
                <button
                  type="button"
                  className="btn sm danger"
                  disabled={pending}
                  onClick={() => {
                    const kept = group.find((g) => g.number !== x.number)?.number ?? order.number;
                    act(
                      () => cancelDuplicate(x.number, kept),
                      `#${x.number} cancelled as duplicate`,
                    );
                  }}
                >
                  <Icon name="x" />
                  Cancel as duplicate
                </button>
              ) : null}
            </div>
          </div>
        ))}
        {missing.length ? (
          <p className="small muted" style={{ margin: 0 }}>
            Also: {missing.map((n) => `#${n}`).join(', ')} (not on this page).
          </p>
        ) : null}
        {detail === null ? null : previous.length ? (
          <div className="prev-sec">
            <div
              className="row"
              style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}
            >
              <h4 className="fr-h" style={{ margin: 0 }}>
                Previous orders · {previous.length}
              </h4>
              <span className="small muted">
                {delivered} delivered · {returned} returned
              </span>
            </div>
            {previous.map((p) => (
              <div key={p.number} className="prev-row">
                <span className="oid" style={{ fontSize: 13 }}>
                  #{p.number}
                </span>
                <span className="small muted">
                  {new Date(p.createdAt).toLocaleDateString('en-GB', {
                    day: 'numeric',
                    month: 'short',
                  })}
                </span>
                <span className="small prev-items">{p.items}</span>
                <span className="small">
                  {p.courier ? (
                    <span className="clogo">
                      <i style={{ background: courierColor(p.courier) }}></i>
                      {p.courier}
                    </span>
                  ) : (
                    <span className="muted">No courier</span>
                  )}
                </span>
                <b className="num small" style={{ textAlign: 'right' }}>
                  {tk(p.total)}
                </b>
                <span style={{ justifySelf: 'end' }}>
                  <Pill status={p.status} />
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="small muted" style={{ padding: '4px 2px' }}>
            No earlier orders from this number.
          </div>
        )}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- fraud report

/** Fraud verdicts (demo LEVEL). */
export const FRAUD_LEVEL = {
  safe: { t: 'Safe customer', c: 'var(--ok)', bg: 'var(--ok-soft)' },
  watch: { t: 'Check before shipping', c: 'var(--warn)', bg: 'var(--warn-soft)' },
  risky: { t: 'High return risk', c: 'var(--bad)', bg: 'var(--bad-soft)' },
  new: { t: 'No courier history', c: 'var(--info)', bg: 'var(--info-soft)' },
} as const;

/** The courier history table (demo .ctable), shared with the Fraud checker page. */
export function CourierHistory({ check }: { check: FraudCheckDto }) {
  return (
    <table className="ctable">
      <thead>
        <tr>
          <th>Courier</th>
          <th>Total</th>
          <th>Delivered</th>
          <th>Returned</th>
          <th style={{ width: '34%' }}>Success rate</th>
        </tr>
      </thead>
      <tbody>
        {check.couriers.map((c) => {
          const p = c.total ? Math.round((c.success / c.total) * 100) : null;
          const col =
            p === null
              ? 'var(--line-2)'
              : p >= 80
                ? 'var(--ok)'
                : p >= 55
                  ? 'var(--warn)'
                  : 'var(--bad)';
          return (
            <tr key={c.name}>
              <td>
                <span className="clogo">
                  <i style={{ background: courierColor(c.name) }}></i>
                  {c.name}
                </span>
              </td>
              <td className="num">{c.total}</td>
              <td className="num">{c.success}</td>
              <td className="num">{c.cancelled}</td>
              <td>
                <div className="row">
                  <div className="bar" style={{ flex: 1 }}>
                    <i style={{ width: `${p ?? 0}%`, background: col }}></i>
                  </div>
                  <span className="num small" style={{ width: 34, textAlign: 'right' }}>
                    {p === null ? '—' : `${p}%`}
                  </span>
                </div>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** The success ring + totals + verdict (demo openFraud / fraudPanel header). */
export function FraudSummary({ check, head }: { check: FraudCheckDto; head?: ReactNode }) {
  const level = fraudRisk(check);
  const L = FRAUD_LEVEL[level];
  const ratio = check.successRatio;
  return (
    <>
      <div
        className="ring"
        style={{ background: `conic-gradient(${L.c} ${(ratio ?? 100) * 3.6}deg, var(--line) 0)` }}
      >
        <div>
          <b className="num" style={{ color: L.c }}>
            {ratio === null ? '—' : `${ratio}%`}
          </b>
          <span className="small muted">success</span>
        </div>
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: head ? 8 : 6,
          flex: 1,
          minWidth: 240,
        }}
      >
        {head}
        <div className="grid3">
          <div>
            <div className="small muted">Total parcels</div>
            <div className="amt num">{check.totalParcels}</div>
          </div>
          <div>
            <div className="small muted">Delivered</div>
            <div className="amt num" style={{ color: 'var(--ok)' }}>
              {check.successParcels}
            </div>
          </div>
          <div>
            <div className="small muted">Returned</div>
            <div className="amt num" style={{ color: 'var(--bad)' }}>
              {check.cancelledParcels}
            </div>
          </div>
        </div>
        <div className="risk-box" style={{ background: L.bg, color: L.c }}>
          <Icon name={level === 'risky' ? 'alert' : 'shield'} />
          <span>
            {L.t}
            {level === 'risky'
              ? '. Ask for advance delivery charge before shipping.'
              : level === 'watch'
                ? '. Call and confirm before sending.'
                : level === 'new'
                  ? '. First time with couriers, confirm by phone.'
                  : '. Safe to ship.'}
          </span>
        </div>
      </div>
    </>
  );
}

export function FraudModal({
  order,
  check: initial,
  enabled,
  panel,
  manage,
  onClose,
  onChecked,
  onBlock,
  onCourier,
}: {
  order: PanelOrderRow;
  check: FraudCheckDto | null;
  enabled: boolean;
  panel: PanelSettings;
  manage: boolean;
  onClose: Done;
  onChecked: (c: FraudCheckDto) => void;
  onBlock: Done;
  onCourier: Done;
}) {
  const toast = useToast();
  const copy = useCopy();
  const [check, setCheck] = useState(initial);
  const [pending, start] = useTransition();
  const run = (fresh: boolean) =>
    start(async () => {
      const r = await runFraudCheck(order.number, fresh);
      if (!r.ok) return toast(r.error);
      setCheck(r.check);
      onChecked(r.check);
    });
  useEffect(() => {
    if (!initial && enabled) run(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once
  }, []);
  const msg = advanceMessage(panel, order);

  return (
    <Modal
      size="mid"
      title="Courier fraud check"
      subtitle={`${order.customerName} · ${fmtPhone(order.phone)}`}
      onClose={onClose}
      footer={
        <>
          {manage ? (
            <button type="button" className="btn danger" onClick={onBlock}>
              <Icon name="ban" />
              Block customer
            </button>
          ) : null}
          {enabled ? (
            <button
              type="button"
              className="btn ghost"
              disabled={pending}
              onClick={() => run(true)}
            >
              <Icon name="refresh" />
              {pending ? 'Checking…' : 'Check again'}
            </button>
          ) : null}
          <span style={{ flex: 1 }}></span>
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
          {manage && !order.courier && OPEN.includes(order.status) && !order.blocked ? (
            <button type="button" className="btn primary" onClick={onCourier}>
              <Icon name="truck" />
              Assign courier
            </button>
          ) : null}
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {!check ? (
          <div className="fc fc-loading">
            {enabled ? (
              <>
                <span className="spin"></span>
                <span className="small muted">Checking 4 couriers…</span>
              </>
            ) : (
              <span className="small muted">
                The fraud check is not set up: add the BD Courier key in{' '}
                <Link href="/admin/settings/fraud">Settings → Fraud checker</Link>.
              </span>
            )}
          </div>
        ) : (
          <>
            <div className="row" style={{ gap: 18, alignItems: 'center' }}>
              <FraudSummary check={check} />
            </div>
            {check.couriers.length ? <CourierHistory check={check} /> : null}
          </>
        )}
        <div className="adv-box">
          <div
            className="row"
            style={{ justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}
          >
            <div>
              <b>Ask for delivery charge in advance</b>
              <div className="small muted">
                {tk(order.delivery)} by bKash or Nagad Send Money to{' '}
                {panel.payNumber || 'your number (set it in Settings)'}
              </div>
            </div>
            <div className="row">
              <button
                type="button"
                className="btn sm"
                onClick={() => copy(msg, 'Advance message copied')}
              >
                <Icon name="copy" />
                Copy
              </button>
              <a
                className="btn sm ok"
                href={`https://wa.me/88${order.phone}?text=${encodeURIComponent(msg)}`}
                target="_blank"
                rel="noopener"
              >
                <Icon name="wa" />
                Send on WhatsApp
              </a>
            </div>
          </div>
          <pre className="adv-msg">{msg}</pre>
        </div>
        {check ? (
          <p className="small muted" style={{ margin: 0 }}>
            Checked {clock(check.checkedAt)} · courier history from BD Courier by phone number.
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- block

export function BlockModal({
  order,
  onClose,
  onDone,
}: {
  order: PanelOrderRow;
  onClose: Done;
  onDone: Done;
}) {
  const toast = useToast();
  const [phone, setPhone] = useState(true);
  const [ip, setIp] = useState(false);
  const [reason, setReason] = useState('');
  const [cancel, setCancel] = useState(OPEN.includes(order.status));
  const [pending, start] = useTransition();
  const box = { padding: '10px 12px', border: '1px solid var(--line)', borderRadius: 10 };
  return (
    <Modal
      title="Block customer"
      subtitle={`${order.customerName} · #${order.number}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={pending || (!phone && !ip)}
            onClick={() =>
              start(async () => {
                const r = await blockFromOrder(order.number, { phone, ip, reason, cancel });
                if (!r.ok) return toast(r.error);
                toast(r.data.added ? 'Customer blocked' : 'Nothing new to block');
                onDone();
              })
            }
          >
            <Icon name="ban" />
            Block
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <label className="row" style={box}>
          <input type="checkbox" checked={phone} onChange={(e) => setPhone(e.target.checked)} />
          <span>
            <b>Phone number</b> <span className="num">{fmtPhone(order.phone)}</span>
          </span>
        </label>
        <label className="row" style={box}>
          <input
            type="checkbox"
            checked={ip}
            disabled={!order.ipAddress}
            onChange={(e) => setIp(e.target.checked)}
          />
          <span>
            <b>IP address</b> <span className="num">{order.ipAddress ?? 'not known'}</span>
            <br />
            <span className="small muted">Stops new orders from this device or network</span>
          </span>
        </label>
        <label className="fl">
          Reason
          <textarea
            className="inp"
            rows={2}
            maxLength={300}
            placeholder="e.g. Refused parcels twice"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        <label className="row small">
          <input type="checkbox" checked={cancel} onChange={(e) => setCancel(e.target.checked)} />
          Also cancel this order
        </label>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- courier

const COURIER_ETA: Record<string, string> = {
  steadfast: 'Inside Dhaka 24h · Outside 48–72h',
  pathao: 'Inside Dhaka 24h · Outside 48h',
  carrybee: 'Inside Dhaka 24h · Outside 48–72h',
  redx: 'Inside Dhaka 24h · Outside 72h',
  paperfly: 'Inside Dhaka 48h · Outside 72h',
};

export function CourierModal({
  orders,
  couriers,
  onClose,
  onDone,
}: {
  orders: PanelOrderRow[];
  couriers: CourierChoice[];
  onClose: Done;
  onDone: Done;
}) {
  const toast = useToast();
  const list = orders.filter((o) => !o.courier && !o.blocked && OPEN.includes(o.status));
  const one = list.length === 1 ? list[0]! : null;
  // only couriers whose keys are set up can book; the others aren't offered
  const connected = couriers.filter((c) => c.ready);
  const first = connected[0];
  const [pick, setPick] = useState<string>(first?.id ?? 'steadfast');
  const [cod, setCod] = useState(one ? String(one.due) : '');
  // empty = the order's own note, else the courier's default note (filled in by the API)
  const [note, setNote] = useState('');
  const [weight, setWeight] = useState(String(first?.weightKg ?? 0.5));
  const choose = (id: string) => {
    const c = couriers.find((x) => x.id === id);
    setPick(id);
    if (c) setWeight(String(c.weightKg));
  };
  const takesWeight = (COURIERS_WITH_WEIGHT as readonly string[]).includes(pick);
  const [cities, setCities] = useState<{ id: number; name: string }[]>([]);
  const [zones, setZones] = useState<{ id: number; name: string }[]>([]);
  const [areas, setAreas] = useState<{ id: number; name: string }[]>([]);
  const [city, setCity] = useState('');
  const [zone, setZone] = useState('');
  const [area, setArea] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const ready = couriers.find((c) => c.id === pick)?.ready ?? false;
  // booked: ask to print the slips now (not printed = the order waits in "Not printed")
  const [booked, setBooked] = useState<{ numbers: string[]; failed: string | null } | null>(null);

  // Pathao needs city + zone: load the lists, guess the city from the district
  useEffect(() => {
    if (pick !== 'pathao' || !ready || !one) return;
    void pathaoOptions('cities').then(
      (r) => r.ok && setCities(r.data as { id: number; name: string }[]),
    );
    void pathaoOptions('cityFor', one.district).then((r) => {
      const id = r.ok ? (r.data as { cityId: number | null }).cityId : null;
      if (id) setCity(String(id));
    });
  }, [pick, ready, one]);
  useEffect(() => {
    if (!city) return;
    void pathaoOptions('zones', city).then(
      (r) => r.ok && setZones(r.data as { id: number; name: string }[]),
    );
  }, [city]);
  useEffect(() => {
    if (!zone) return;
    void pathaoOptions('areas', zone).then(
      (r) => r.ok && setAreas(r.data as { id: number; name: string }[]),
    );
  }, [zone]);

  const book = () => {
    setError(null);
    start(async () => {
      if (one) {
        const r = await bookCourier(one.number, {
          courier: pick,
          cod: Number(cod) || 0,
          note: note || null,
          ...(takesWeight && Number(weight) > 0 ? { weightKg: Number(weight) } : {}),
          ...(pick === 'pathao'
            ? {
                pathao: {
                  cityId: Number(city),
                  zoneId: Number(zone),
                  areaId: area ? Number(area) : null,
                },
              }
            : {}),
        });
        if (!r.ok) return setError(r.error);
        toast(`Parcel booked · CN ${r.data.consignmentId}`);
        setBooked({ numbers: [one.number], failed: null });
      } else {
        const r = await bookCourierBulk(
          list.map((o) => o.number),
          pick,
        );
        if (!r.ok) return setError(r.error);
        toast(
          `${r.data.booked.length} parcels booked${r.data.failed.length ? ` · ${r.data.failed.length} failed` : ''}`,
        );
        const failed = r.data.failed.length
          ? r.data.failed.map((f) => `#${f.number}: ${f.reason}`).join(' · ')
          : null;
        if (!r.data.booked.length) return setError(failed);
        setBooked({ numbers: r.data.booked, failed });
      }
    });
  };

  if (booked) {
    const n = booked.numbers.length;
    const open = (type: 'slip' | 'invoice') => {
      window.open(`/admin/print?type=${type}&numbers=${booked.numbers.join(',')}`, '_blank');
      onDone();
    };
    return (
      <Modal
        title={n > 1 ? `${n} parcels booked` : `Parcel booked · #${booked.numbers[0]}`}
        subtitle="Print the slip now?"
        onClose={onDone}
        footer={
          <>
            <button type="button" className="btn" onClick={onDone}>
              Later
            </button>
            <button type="button" className="btn" onClick={() => open('invoice')}>
              Print invoice{n > 1 ? 's' : ''}
            </button>
            <button type="button" className="btn primary" onClick={() => open('slip')}>
              Print slip{n > 1 ? 's' : ''}
            </button>
          </>
        }
      >
        <p className="small" style={{ margin: 0 }}>
          {n > 1 ? 'These orders stay' : 'The order stays'} in the <b>Not printed</b> tab until
          {n > 1 ? ' their slips are' : ' its slip is'} printed.
        </p>
        {booked.failed ? (
          <p className="small" style={{ margin: '10px 0 0', color: 'var(--bad)' }}>
            Not booked: {booked.failed}
          </p>
        ) : null}
      </Modal>
    );
  }

  if (list.length && !connected.length) {
    return (
      <Modal
        title="No courier connected"
        subtitle="Connect a courier to book parcels"
        onClose={onClose}
        footer={
          <>
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <Link className="btn primary" href="/admin/shipments">
              <Icon name="truck" />
              Connect a courier
            </Link>
          </>
        }
      >
        <p className="small" style={{ margin: 0 }}>
          Add your courier&apos;s API details once (Steadfast, Pathao or CarryBee). After that,
          parcels are booked from here in one click.
        </p>
      </Modal>
    );
  }

  if (!list.length) {
    return (
      <Modal
        title="Send to courier"
        onClose={onClose}
        footer={
          <button type="button" className="btn" onClick={onClose}>
            Close
          </button>
        }
      >
        None of the selected orders can be sent to a courier (already sent, blocked, or closed).
      </Modal>
    );
  }
  const pathaoBulk = !one && pick === 'pathao';
  return (
    <Modal
      size="mid"
      title={one ? `Assign courier · #${one.number}` : `Send ${list.length} orders to courier`}
      subtitle={
        one
          ? `${one.customerName}, ${one.district}`
          : `Total COD ${tk(list.reduce((n, o) => n + o.due, 0))}`
      }
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={
              pending ||
              !ready ||
              pathaoBulk ||
              (pick === 'pathao' && one !== null && (!city || !zone))
            }
            onClick={book}
          >
            <Icon name="truck" />
            {pending ? 'Booking…' : `Create consignment${list.length > 1 ? 's' : ''}`}
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="choices">
          {connected.map((c) => (
            <button
              key={c.id}
              type="button"
              className={pick === c.id ? 'choice on' : 'choice'}
              onClick={() => choose(c.id)}
            >
              <span className="cl" style={{ background: COURIER_COLOR[c.id] ?? '#5E6470' }}>
                {c.name[0]}
              </span>
              <span>
                <b>{c.name}</b>
                <small>{COURIER_ETA[c.id] ?? ''}</small>
              </span>
            </button>
          ))}
        </div>
        {one ? (
          <>
            <div className="grid2">
              <label className="fl">
                COD amount
                <input
                  className="inp num"
                  inputMode="numeric"
                  value={cod}
                  onChange={(e) => setCod(e.target.value.replace(/\D/g, ''))}
                />
              </label>
              <label className="fl">
                Items
                <input
                  className="inp num"
                  disabled
                  value={one.items.reduce((n, i) => n + i.quantity, 0)}
                />
              </label>
            </div>
            {pick === 'pathao' && ready ? (
              <div className="grid3">
                <label className="fl">
                  City
                  <select
                    className="inp"
                    value={city}
                    onChange={(e) => {
                      // a new city clears the zone and area chosen for the old one
                      setCity(e.target.value);
                      setZones([]);
                      setZone('');
                      setAreas([]);
                      setArea('');
                    }}
                  >
                    <option value="">Choose…</option>
                    {cities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="fl">
                  Zone
                  <select
                    className="inp"
                    value={zone}
                    disabled={!zones.length}
                    onChange={(e) => {
                      setZone(e.target.value);
                      setAreas([]);
                      setArea('');
                    }}
                  >
                    <option value="">Choose…</option>
                    {zones.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="fl">
                  Area (optional)
                  <select
                    className="inp"
                    value={area}
                    disabled={!areas.length}
                    onChange={(e) => setArea(e.target.value)}
                  >
                    <option value="">—</option>
                    {areas.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            ) : null}
            <div className={takesWeight ? 'grid2' : undefined}>
              {takesWeight ? (
                <label className="fl">
                  Parcel weight (kg)
                  <input
                    className="inp num"
                    inputMode="decimal"
                    value={weight}
                    onChange={(e) => setWeight(e.target.value.replace(/[^\d.]/g, ''))}
                  />
                </label>
              ) : null}
              <label className="fl">
                Note for rider
                <input
                  className="inp"
                  maxLength={250}
                  placeholder={
                    couriers.find((c) => c.id === pick)?.note
                      ? `Empty = order note, else "${couriers.find((c) => c.id === pick)!.note}"`
                      : 'Empty = the order note · e.g. Call before delivery'
                  }
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </label>
            </div>
          </>
        ) : (
          <div className="small muted">{list.map((o) => `#${o.number}`).join(', ')}</div>
        )}
        {pathaoBulk ? (
          <div
            className="cust-hint"
            style={{ background: 'var(--warn-soft)', color: 'var(--warn)' }}
          >
            <Icon name="alert" />
            <span>
              Pathao needs a city and zone for each parcel: send Pathao orders one at a time.
            </span>
          </div>
        ) : null}
        {error ? (
          <div className="cust-hint" style={{ background: 'var(--bad-soft)', color: 'var(--bad)' }}>
            <Icon name="alert" />
            <span>{error}</span>
          </div>
        ) : null}
        <div className="cust-hint" style={{ background: 'var(--info-soft)', color: 'var(--info)' }}>
          <Icon name="truck" />
          <span>
            A consignment (CN) number and tracking code are created and shown on the order. Status
            moves to <b>Shipped</b>.
          </span>
        </div>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- confirm

export function ConfirmModal({
  title,
  text,
  confirm,
  danger,
  onClose,
  onConfirm,
}: {
  title: string;
  text: string;
  confirm: string;
  danger?: boolean;
  onClose: Done;
  onConfirm: () => Promise<void> | void;
}) {
  const [pending, start] = useTransition();
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            Keep it
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={pending}
            onClick={() => start(async () => onConfirm())}
          >
            {danger ? <Icon name="trash" /> : null}
            {confirm}
          </button>
        </>
      }
    >
      {text}
    </Modal>
  );
}
