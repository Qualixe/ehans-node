'use client';

import {
  type FraudCheckDto,
  fraudRisk,
  ORDER_SOURCES,
  ORDER_STATUS_LABELS,
  customerBadge,
  type CustomerHistory,
  ORDER_STATUSES,
  type OrderStatusName,
  type OrderViewer,
  PANEL_DATE_RANGES,
  type PanelFilters,
  type PanelOrderDetail,
  type PanelOrderRow,
  type MetaPurchaseTrigger,
  type PanelOrdersPage,
  type PanelSettings,
  type PanelTab,
  TO_CONFIRM_STATUSES,
} from '@ehans/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import {
  getPanelOrder,
  panelBulk,
  sendMetaPurchase,
  setPanelStatus,
  syncCourier,
  removeCourierBooking,
} from '@/app/admin/(panel)/orders/panel-actions';
import { runFraudCheck } from '@/app/admin/(panel)/orders/actions';
import { type DemoIconName, Icon } from '../demo-icon';
import { OrderFormModal, seedFromOrder, type FormSeed } from './order-form-modal';
import { OrderViewersBadge, useOrdersBeingViewed } from './order-presence';
import {
  BlockModal,
  ConfirmModal,
  CourierModal,
  DuplicatesModal,
  FraudModal,
  NotesModal,
} from './order-modals';
import { SmsModal } from './sms-modal';
import { MetaPurchaseLine } from './meta-purchase-line';
import { StatusModal } from './status-modal';
import { PaymentLine } from './payment-line';
import {
  ago,
  Avatar,
  clock,
  fmtPhone,
  type MenuItem,
  PopMenu,
  STATUS_PILL,
  tk,
  ToastProvider,
  useCopy,
  useToast,
} from './panel-ui';

type Modal =
  | { kind: 'edit'; number: string | null; seed: FormSeed; detail: PanelOrderDetail | null }
  | { kind: 'notes' | 'dups' | 'fraud' | 'block' | 'delete' | 'sms'; order: PanelOrderRow }
  | { kind: 'courier'; orders: PanelOrderRow[] }
  | { kind: 'status'; order: PanelOrderRow }
  | null;

const OPEN = ['pending', 'confirmed', 'no_answer', 'follow_up', 'ready'];
const STATUS_ICON: Record<OrderStatusName, string> = {
  pending: 'clock',
  confirmed: 'check',
  no_answer: 'phone',
  follow_up: 'pause',
  ready: 'box',
  shipped: 'truck',
  delivered: 'check',
  partial: 'box',
  returned: 'undo',
  fake: 'alert',
  cancelled: 'x',
};
/** Order sources (demo SRC): colour and icon. */
export const SRC: Record<string, { c: string; i: DemoIconName }> = {
  Website: { c: '#2F6DB0', i: 'globe' },
  'Landing page': { c: '#6A55B5', i: 'note' },
  Facebook: { c: '#1877F2', i: 'fb' },
  Google: { c: '#D93025', i: 'google' },
  Instagram: { c: '#C13584', i: 'insta' },
  TikTok: { c: '#25252B', i: 'tiktok' },
  WhatsApp: { c: '#1F9D55', i: 'wa' },
  'WP SMS': { c: '#1F9D55', i: 'wa' },
  'WP Call': { c: '#1F9D55', i: 'wa' },
  'Phone call': { c: '#5E6470', i: 'phone' },
  'IP call': { c: '#2F6DB0', i: 'ipcall' },
  'Night shift': { c: '#5B4FB5', i: 'moon' },
  POS: { c: '#5E6470', i: 'pos' },
};
const SHORT: Record<string, string> = {
  WhatsApp: 'WA',
  'WP SMS': 'WP SMS',
  'WP Call': 'WP Call',
  'Phone call': 'Call',
  'IP call': 'IP call',
  'Night shift': 'Night',
  POS: 'POS',
  Facebook: 'FB',
  Instagram: 'IG',
  TikTok: 'TT',
  Website: 'Web',
  'Landing page': 'LP',
  Google: 'Google',
};

/** Today's orders / waiting / shipped / … boxes above the order list. */
const SHOW_KPIS = false;

export function OrdersPanel(props: {
  data: PanelOrdersPage;
  filters: PanelFilters;
  manage: boolean;
  perPage: number;
  panel: PanelSettings;
}) {
  return (
    <ToastProvider>
      <Panel {...props} />
    </ToastProvider>
  );
}

function Panel({
  data,
  filters,
  manage,
  perPage,
  panel,
}: {
  data: PanelOrdersPage;
  filters: PanelFilters;
  manage: boolean;
  perPage: number;
  panel: PanelSettings;
}) {
  const router = useRouter();
  const toast = useToast();
  const beingViewed = useOrdersBeingViewed();
  const copy = useCopy();
  const [, startNav] = useTransition();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [modal, setModal] = useState<Modal>(null);
  const [menu, setMenu] = useState<{ anchor: HTMLElement; items: MenuItem[] } | null>(null);
  // saved checks from the server, plus the ones run on this page since
  const [checked, setChecks] = useState<Record<string, FraudCheckDto>>({});
  const checks = { ...data.fraudChecks, ...checked };
  const [checking, setChecking] = useState<Set<string>>(new Set());
  const [q, setQ] = useState(filters.q ?? '');
  const rows = data.items;

  const go = (change: Partial<PanelFilters> & { page?: number; perPage?: number }) => {
    const next = { ...filters, perPage: String(perPage), ...change } as Record<string, unknown>;
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(next))
      if (
        v !== undefined &&
        v !== '' &&
        v !== null &&
        !(k === 'tab' && v === 'all') &&
        !(k === 'date' && v === 'all')
      )
        params.set(k, String(v));
    if (!change.page) params.delete('page');
    if (params.get('perPage') === '50') params.delete('perPage');
    setSelected(new Set());
    startNav(() => router.push(`/admin/orders${params.size ? `?${params}` : ''}`));
  };
  const refresh = () => {
    setModal(null);
    startNav(() => router.refresh());
  };

  // courier webhooks, new orders and other staff change rows while the list is open: re-read it
  // quietly every 20 s (not while a popup or menu is open, something is typed in, or the tab is hidden)
  const busy = useRef(false);
  useEffect(() => {
    busy.current = Boolean(modal || menu);
  }, [modal, menu]);
  useEffect(() => {
    const tick = () => {
      if (document.hidden || busy.current) return;
      const el = document.activeElement;
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return;
      router.refresh();
    };
    const t = window.setInterval(tick, 20_000);
    const onVisible = () => {
      if (!document.hidden) tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [router]);

  // search as you type
  const typed = useRef(false);
  useEffect(() => {
    if (!typed.current) return;
    const t = window.setTimeout(() => go({ q: q || undefined }), 350);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on typing
  }, [q]);

  const status = async (o: PanelOrderRow, s: OrderStatusName) => {
    if (s === 'shipped' && !o.courier) return setModal({ kind: 'courier', orders: [o] });
    const r = await setPanelStatus(o.number, s);
    if (!r.ok) return toast(r.error);
    toast(`#${o.number} → ${ORDER_STATUS_LABELS[s]}`);
    refresh();
  };
  const openEdit = async (o: PanelOrderRow, clone = false) => {
    const r = await getPanelOrder(o.number);
    if (!r.ok) return toast(r.error);
    const seed = seedFromOrder(r.data);
    setModal(
      clone
        ? {
            kind: 'edit',
            number: null,
            seed: { ...seed, status: 'pending', advance: 0 },
            detail: null,
          }
        : { kind: 'edit', number: o.number, seed, detail: r.data },
    );
  };
  const fraudQuick = async (numbers: string[]) => {
    setChecking((s) => new Set([...s, ...numbers]));
    let risky = 0;
    let done = 0;
    let failure: string | null = null;
    for (const n of numbers) {
      const r = await runFraudCheck(n, false);
      if (r.ok) {
        const o = rows.find((x) => x.number === n)!;
        setChecks((c) => ({ ...c, [o.phone]: r.check }));
        if (fraudRisk(r.check) === 'risky') risky++;
        done++;
      } else {
        failure ??= r.error;
        // the same problem (no key, no credit, BD Courier down) would fail every other one too
        break;
      }
    }
    setChecking((s) => new Set([...s].filter((x) => !numbers.includes(x))));
    // say what really happened: never "done" for a check that failed
    if (failure) {
      toast(
        done
          ? `${done} of ${numbers.length} checked. Then: ${failure}`
          : `Courier check failed: ${failure}`,
      );
      return;
    }
    toast(
      numbers.length === 1
        ? 'Courier check done'
        : `${numbers.length} orders checked${risky ? ` · ${risky} risky` : ''}`,
    );
  };
  const orderText = (o: PanelOrderRow) =>
    [
      `Order #${o.number}`,
      `${o.customerName} · ${o.phone}`,
      `${o.address}, ${o.district}`,
      ...o.items.map(
        (i) =>
          `${i.name}${i.variantTitle ? ` (${i.variantTitle})` : ''} × ${i.quantity} = ${tk(i.unitPrice * i.quantity)}`,
      ),
      `Delivery ${tk(o.delivery)}${o.discount ? ` · Discount −${tk(o.discount)}` : ''}`,
      `Total ${tk(o.total)}${o.advance ? ` · Advance ${tk(o.advance)} · Collect ${tk(o.due)}` : ''}`,
    ].join('\n');

  // after the parcel was deleted / cancelled in the courier's own panel
  const unbook = async (o: PanelOrderRow) => {
    const name = o.courier?.name ?? 'the courier';
    if (
      !window.confirm(
        `Remove the ${name} booking from #${o.number}?\n\nDo this only after the parcel was deleted or cancelled in ${name}'s own panel: nothing is sent to ${name}. The order goes back to Ready for delivery so it can be sent again.`,
      )
    )
      return;
    const r = await removeCourierBooking(o.number);
    toast(r.ok ? `Courier booking removed from #${o.number}` : r.error);
    if (r.ok) refresh();
  };

  const moreMenu = (o: PanelOrderRow, anchor: HTMLElement) =>
    setMenu({
      anchor,
      items: [
        { label: 'Edit order', icon: 'edit', onSelect: () => void openEdit(o) },
        {
          label: 'Invoice',
          icon: 'printer',
          onSelect: () => window.open(`/admin/print?type=invoice&numbers=${o.number}`, '_blank'),
        },
        {
          label: 'Print slip',
          icon: 'tag',
          onSelect: () => window.open(`/admin/print?type=slip&numbers=${o.number}`, '_blank'),
        },
        {
          label: 'Fraud check',
          icon: 'shield',
          onSelect: () => setModal({ kind: 'fraud', order: o }),
        },
        {
          label: manage ? 'Send SMS' : 'SMS history',
          icon: 'message',
          onSelect: () => setModal({ kind: 'sms', order: o }),
        },
        {
          label: 'Copy order details',
          icon: 'copy',
          onSelect: () => copy(orderText(o), 'Order details copied'),
        },
        ...(manage
          ? ([
              {
                label: 'Duplicate this order',
                icon: 'dup',
                onSelect: () => void openEdit(o, true),
              },
              '-',
              {
                label: 'Call not received',
                icon: 'phone',
                onSelect: () => void status(o, 'no_answer'),
              },
              { label: 'Follow up', icon: 'clock', onSelect: () => void status(o, 'follow_up') },
              {
                label: 'Mark as fake order',
                icon: 'alert',
                danger: true,
                onSelect: () => void status(o, 'fake'),
              },
              ...(o.courier && !['delivered', 'partial', 'returned'].includes(o.status)
                ? [
                    {
                      label: 'Remove courier booking',
                      icon: 'truck',
                      danger: true,
                      onSelect: () => void unbook(o),
                    } as MenuItem,
                  ]
                : []),
              {
                label: 'Cancel order',
                icon: 'x',
                danger: true,
                onSelect: () => void status(o, 'cancelled'),
              },
              {
                label: 'Block phone / IP',
                icon: 'ban',
                danger: true,
                onSelect: () => setModal({ kind: 'block', order: o }),
              },
              {
                label: 'Move to trash',
                icon: 'trash',
                danger: true,
                onSelect: () => setModal({ kind: 'delete', order: o }),
              },
            ] as MenuItem[])
          : []),
      ],
    });
  const sendPurchase = async (o: PanelOrderRow) => {
    const r = await sendMetaPurchase(o.number);
    toast(r.ok ? `Purchase for #${o.number} sent to Facebook` : r.error);
    if (r.ok) refresh();
    return r.ok;
  };

  const bulk = async (
    action: 'status' | 'assign' | 'delete',
    extra: { status?: OrderStatusName; staffId?: string | null } = {},
  ) => {
    const r = await panelBulk(action, [...selected], extra);
    if (!r.ok) return toast(r.error);
    toast(
      action === 'delete'
        ? `${r.data.updated} orders moved to the trash`
        : action === 'assign'
          ? `${r.data.updated} orders assigned`
          : `${r.data.updated} orders ${
              extra.status === 'confirmed'
                ? 'confirmed'
                : `moved to ${ORDER_STATUS_LABELS[extra.status!]}`
            }${r.data.skipped.length ? ` · ${r.data.skipped.length} skipped` : ''}`,
    );
    setSelected(new Set());
    refresh();
  };

  const k = data.kpis;
  const kpis: { l: string; v: string; h: string; c: string; i: DemoIconName }[] = [
    {
      l: "Today's orders",
      v: String(k.todayOrders),
      h: `${tk(k.todayValue)} order value`,
      c: 'var(--brand)',
      i: 'bag',
    },
    {
      l: 'Waiting to confirm',
      v: String(k.waiting),
      h: `${k.noAnswer} call not received · ${k.followUp} follow up`,
      c: 'var(--info)',
      i: 'phone',
    },
    {
      l: 'Shipped',
      v: String(k.shipped),
      h: `${tk(k.codToCollect)} COD to collect`,
      c: 'var(--violet)',
      i: 'truck',
    },
    {
      l: 'Delivery success',
      v: `${k.deliverySuccess}%`,
      h: `${k.delivered} delivered · ${k.returned} returned`,
      c: 'var(--ok)',
      i: 'check',
    },
    {
      l: 'Sales value',
      v: tk(k.salesValue),
      h: 'Excludes cancelled, returned and fake',
      c: 'var(--warn)',
      i: 'cash',
    },
    {
      l: 'Duplicate alerts',
      v: String(k.duplicates),
      h: 'Open orders with same phone or IP',
      c: 'var(--bad)',
      i: 'dup',
    },
  ];
  const tabs: [PanelTab, string][] = [
    ['all', 'All'],
    ...ORDER_STATUSES.map((s) => [s, ORDER_STATUS_LABELS[s]] as [PanelTab, string]),
    ['dup', 'Duplicates'],
    ['blocked', 'Blocked'],
    ['unprinted', 'Not printed'],
  ];
  const tab = filters.tab ?? 'all';
  const allChecked = rows.length > 0 && rows.every((o) => selected.has(o.number));
  const selectedRows = rows.filter((o) => selected.has(o.number));

  return (
    <>
      {/* the summary boxes are hidden for now (owner's request); flip SHOW_KPIS to bring them back */}
      {SHOW_KPIS ? (
        <div className="kpis">
          {kpis.map((x) => (
            <div key={x.l} className="card kpi" style={{ ['--k' as string]: x.c }}>
              <div className="lbl">
                <Icon name={x.i} />
                {x.l}
              </div>
              <div className="val num">{x.v}</div>
              <div className="hint">{x.h}</div>
            </div>
          ))}
        </div>
      ) : null}

      <div className="pin-head">
        <div className="tabs tabs-wrap" role="tablist" aria-label="Order status">
          {tabs.map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              className={tab === key ? 'on' : ''}
              onClick={() => go({ tab: key })}
            >
              {label}
              <span className="c num">{data.tabs[key] ?? 0}</span>
            </button>
          ))}
          <Link href="/admin/orders/trash" role="tab" aria-selected={false} title="Deleted orders">
            <Icon name="trash" />
            Trash
          </Link>
        </div>

        <div className="toolbar">
          <div className="search has-x">
            <Icon name="search" />
            <input
              className="inp"
              placeholder="Search by name, phone, order ID, CN or product"
              aria-label="Search orders"
              // a search box, not a sign-in field: browsers and password managers must not fill a saved email in
              type="search"
              name="order-search"
              autoComplete="off"
              data-1p-ignore
              data-lpignore="true"
              data-bwignore
              data-form-type="other"
              value={q}
              onChange={(e) => {
                typed.current = true;
                setQ(e.target.value);
              }}
            />
            <button
              type="button"
              className="search-x"
              aria-label="Clear search"
              title="Clear search"
              hidden={!q}
              onClick={() => {
                typed.current = true;
                setQ('');
              }}
            >
              <Icon name="x" />
            </button>
          </div>
          <span className="date-pick">
            <select
              className="inp"
              aria-label="Date"
              value={filters.date ?? 'all'}
              onChange={(e) =>
                go({ date: e.target.value as PanelFilters['date'], from: undefined, to: undefined })
              }
            >
              {Object.entries(PANEL_DATE_RANGES).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
            {filters.date === 'custom' ? (
              <span className="range">
                <input
                  className="inp"
                  type="date"
                  aria-label="From date"
                  defaultValue={filters.from}
                  onChange={(e) => go({ from: e.target.value || undefined })}
                />
                <span className="muted small">to</span>
                <input
                  className="inp"
                  type="date"
                  aria-label="To date"
                  defaultValue={filters.to}
                  onChange={(e) => go({ to: e.target.value || undefined })}
                />
              </span>
            ) : null}
          </span>
          <select
            className="inp"
            aria-label="Team"
            value={filters.assignee ?? ''}
            onChange={(e) => go({ assignee: e.target.value || undefined })}
          >
            <option value="">All teams</option>
            <option value="none">Unassigned</option>
            {data.staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            className="inp"
            aria-label="Courier"
            value={filters.courier ?? ''}
            onChange={(e) => go({ courier: e.target.value || undefined })}
          >
            <option value="">All couriers</option>
            <option value="none">Not assigned</option>
            {data.couriers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            className="inp"
            aria-label="Source"
            value={filters.source ?? ''}
            onChange={(e) => go({ source: e.target.value || undefined })}
          >
            <option value="">All sources</option>
            <option value="manual">Manual orders</option>
            <option value="recovered">Recovered orders</option>
            {ORDER_SOURCES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>

        <div className="sum-line">
          <span>
            <b className="num">{data.summary.count}</b>{' '}
            {data.summary.count === 1 ? 'order' : 'orders'}
          </span>
          <span className="dotsep"></span>
          <span>
            Value <b className="num">{tk(data.summary.value)}</b>
          </span>
          <span className="dotsep"></span>
          <span className="muted">
            {PANEL_DATE_RANGES[filters.date ?? 'all']}
            {filters.source === 'manual'
              ? ' · manual orders'
              : filters.source === 'recovered'
                ? ' · recovered orders'
                : ''}
          </span>
        </div>

        <div className={manage && selected.size ? 'bulk show' : 'bulk'}>
          <b>{selected.size} selected</b>
          <span style={{ flex: 1 }}></span>
          <button
            type="button"
            className="btn sm"
            onClick={() => void bulk('status', { status: 'confirmed' })}
          >
            <Icon name="check" />
            Confirm
          </button>
          <button
            type="button"
            className="btn sm"
            onClick={(e) =>
              setMenu({
                anchor: e.currentTarget,
                items: ORDER_STATUSES.map((s) => ({
                  label: ORDER_STATUS_LABELS[s],
                  icon: STATUS_ICON[s],
                  danger: s === 'cancelled' || s === 'fake',
                  onSelect: () => void bulk('status', { status: s }),
                })),
              })
            }
          >
            <Icon name="hist" />
            Change status
          </button>
          <button
            type="button"
            className="btn sm"
            onClick={() => void fraudQuick(selectedRows.map((o) => o.number))}
          >
            <Icon name="shield" />
            Check courier
          </button>
          <button
            type="button"
            className="btn sm"
            onClick={() => setModal({ kind: 'courier', orders: selectedRows })}
          >
            <Icon name="truck" />
            Send to courier
          </button>
          <button
            type="button"
            className="btn sm"
            onClick={(e) =>
              setMenu({
                anchor: e.currentTarget,
                items: [
                  {
                    label: 'Unassigned',
                    icon: 'users',
                    onSelect: () => void bulk('assign', { staffId: null }),
                  },
                  ...data.staff.map((s) => ({
                    label: s.name,
                    icon: 'users',
                    onSelect: () => void bulk('assign', { staffId: s.id }),
                  })),
                ],
              })
            }
          >
            <Icon name="users" />
            Assign team
          </button>
          <a
            className="btn sm"
            href={`/admin/print?type=invoice&numbers=${[...selected].join(',')}`}
            target="_blank"
            rel="noopener"
          >
            <Icon name="print" />
            Invoices
          </a>
          <a
            className="btn sm"
            href={`/admin/print?type=slip&numbers=${[...selected].join(',')}`}
            target="_blank"
            rel="noopener"
          >
            <Icon name="tag" />
            Slips
          </a>
          <button
            type="button"
            className="btn sm"
            onClick={() => setModal({ kind: 'delete', order: selectedRows[0]! })}
          >
            <Icon name="trash" />
            Trash
          </button>
          <button type="button" className="btn sm" onClick={() => setSelected(new Set())}>
            <Icon name="x" />
            Clear
          </button>
        </div>
      </div>

      <div className="ot-wrap">
        <div className="tbl-wrap">
          <table className="ot cards">
            <thead>
              <tr>
                {manage ? (
                  <th style={{ width: 34 }}>
                    <input
                      type="checkbox"
                      aria-label="Select all"
                      checked={allChecked}
                      onChange={() =>
                        setSelected(allChecked ? new Set() : new Set(rows.map((o) => o.number)))
                      }
                    />
                  </th>
                ) : null}
                <th>Order</th>
                <th>Customer</th>
                <th>Products · amount</th>
                <th>Status · handled by</th>
                <th>Courier · fraud check</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {rows.length ? (
                rows.map((o) => (
                  <Row
                    key={o.id}
                    o={o}
                    viewers={beingViewed[o.number]}
                    manage={manage}
                    selected={selected.has(o.number)}
                    onSelect={() =>
                      setSelected((s) => {
                        const n = new Set(s);
                        if (n.has(o.number)) n.delete(o.number);
                        else n.add(o.number);
                        return n;
                      })
                    }
                    check={checks[o.phone] ?? null}
                    checking={checking.has(o.number)}
                    fraudEnabled={data.fraudEnabled}
                    fraudOff={data.fraudOff}
                    onEdit={() => void openEdit(o)}
                    onMore={(el) => moreMenu(o, el)}
                    onStatusMenu={() => setModal({ kind: 'status', order: o })}
                    onStatus={(s) => void status(o, s)}
                    onCourier={() => setModal({ kind: 'courier', orders: [o] })}
                    onUnbook={() => void unbook(o)}
                    onSync={async () => {
                      const r = await syncCourier(o.number);
                      toast(
                        r.ok
                          ? r.data.courierStatus === 'not_found'
                            ? `${o.courier?.name ?? 'The courier'} has no parcel with this CN (deleted?)`
                            : `Courier status: ${r.data.courierStatus.replace(/_/g, ' ')}`
                          : r.error,
                      );
                      if (r.ok) refresh();
                    }}
                    onFraud={() => setModal({ kind: 'fraud', order: o })}
                    onFraudQuick={() => void fraudQuick([o.number])}
                    onNote={() => setModal({ kind: 'notes', order: o })}
                    onDups={() => setModal({ kind: 'dups', order: o })}
                    metaPurchase={data.metaPurchase}
                    onMetaPurchase={async () => {
                      await sendPurchase(o);
                    }}
                    copy={copy}
                  />
                ))
              ) : (
                <tr>
                  <td colSpan={manage ? 7 : 6}>
                    <div className="empty">
                      No orders match these filters.{' '}
                      <button
                        type="button"
                        className="btn sm"
                        onClick={() => {
                          setQ('');
                          startNav(() => router.push('/admin/orders'));
                        }}
                      >
                        Clear filters
                      </button>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="tbl-foot">
          <span>
            Showing {rows.length} of {data.total} orders · {data.allOrders} in total
          </span>
          <span className="row">
            <span className="num">Value {tk(data.summary.value)}</span>
            <select
              className="inp"
              style={{ width: 'auto', padding: '4px 8px' }}
              aria-label="Per page"
              value={perPage}
              onChange={(e) => go({ perPage: Number(e.target.value) })}
            >
              {[20, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n} per page
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn sm"
              disabled={data.page <= 1}
              onClick={() => go({ page: data.page - 1 })}
            >
              Prev
            </button>
            <span className="num">
              {data.page} / {data.totalPages}
            </span>
            <button
              type="button"
              className="btn sm"
              disabled={data.page >= data.totalPages}
              onClick={() => go({ page: data.page + 1 })}
            >
              Next
            </button>
          </span>
        </div>
      </div>

      {menu ? (
        <PopMenu anchor={menu.anchor} items={menu.items} onClose={() => setMenu(null)} />
      ) : null}
      {modal?.kind === 'edit' ? (
        <OrderFormModal
          number={modal.number}
          seed={modal.seed}
          detail={modal.detail}
          staff={data.staff}
          onClose={() => setModal(null)}
          onSaved={refresh}
        />
      ) : null}
      {modal?.kind === 'notes' ? (
        <NotesModal
          order={modal.order}
          panel={panel}
          onClose={() => setModal(null)}
          onSaved={refresh}
        />
      ) : null}
      {modal?.kind === 'dups' ? (
        <DuplicatesModal
          order={modal.order}
          rows={rows}
          onClose={() => setModal(null)}
          onChanged={refresh}
          onShowAll={(phone) => {
            setModal(null);
            setQ(phone);
            go({ q: phone, tab: 'all' });
          }}
        />
      ) : null}
      {modal?.kind === 'fraud' ? (
        <FraudModal
          order={modal.order}
          check={checks[modal.order.phone] ?? null}
          enabled={data.fraudEnabled}
          panel={panel}
          manage={manage}
          onClose={() => setModal(null)}
          onChecked={(c) => setChecks((s) => ({ ...s, [modal.order.phone]: c }))}
          onBlock={() => setModal({ kind: 'block', order: modal.order })}
          onCourier={() => setModal({ kind: 'courier', orders: [modal.order] })}
        />
      ) : null}
      {modal?.kind === 'sms' ? (
        <SmsModal order={modal.order} manage={manage} onClose={() => setModal(null)} />
      ) : null}
      {modal?.kind === 'block' ? (
        <BlockModal order={modal.order} onClose={() => setModal(null)} onDone={refresh} />
      ) : null}
      {modal?.kind === 'status' ? (
        <StatusModal
          order={modal.order}
          trigger={data.metaPurchase}
          onClose={() => setModal(null)}
          onChange={async (s) => {
            setModal(null);
            await status(modal.order, s);
          }}
          onSendPurchase={() => sendPurchase(modal.order)}
        />
      ) : null}
      {modal?.kind === 'courier' ? (
        <CourierModal
          orders={modal.orders}
          couriers={data.couriers}
          onClose={() => setModal(null)}
          onDone={refresh}
        />
      ) : null}
      {modal?.kind === 'delete' ? (
        <ConfirmModal
          title={
            selected.size > 1
              ? `Move ${selected.size} orders to the trash?`
              : `Move order #${modal.order.number} to the trash?`
          }
          text="It leaves the order list and reports; open orders put their products back in stock. You can restore it from Trash."
          confirm="Move to trash"
          danger
          onClose={() => setModal(null)}
          onConfirm={async () => {
            const numbers = selected.size > 1 ? [...selected] : [modal.order.number];
            const r = await panelBulk('delete', numbers);
            if (!r.ok) return toast(r.error);
            toast(
              numbers.length > 1
                ? `${r.data.updated} orders moved to the trash`
                : `Order #${modal.order.number} moved to the trash`,
            );
            setSelected(new Set());
            refresh();
          }}
        />
      ) : null}
    </>
  );
}

/** Courier brand colours (demo COURIERS). */
const COURIER_COLOR: Record<string, string> = {
  steadfast: '#0E9F6E',
  pathao: '#E5322D',
  redx: '#C8102E',
  paperfly: '#1C6FD1',
};

/** Fraud verdicts (demo LEVEL / VERDICT). */
const LEVEL = {
  safe: { c: 'var(--ok)', bg: 'var(--ok-soft)', v: 'Safe' },
  watch: { c: 'var(--warn)', bg: 'var(--warn-soft)', v: 'Check first' },
  risky: { c: 'var(--bad)', bg: 'var(--bad-soft)', v: 'Risky' },
  new: { c: 'var(--info)', bg: 'var(--info-soft)', v: 'New' },
} as const;

function SourceTags({ o }: { o: PanelOrderRow }) {
  const src = SRC[o.source] ?? { c: '#5E6470', i: 'globe' as DemoIconName };
  return (
    <div className="src-line">
      {o.recovered ? null : o.manual ? (
        // a recovered checkout shows only its "Recovered" tag
        <span className="src-tag manual" title={`Manual order via ${o.source}`}>
          Manual · {SHORT[o.source] ?? o.source}
        </span>
      ) : (
        <span className="src-tag" style={{ ['--sc' as string]: src.c }}>
          <Icon name={src.i} />
          {o.source}
        </span>
      )}
      {o.recovered ? (
        <span className="src-tag rec" title="Recovered from an incomplete checkout">
          <Icon name="refresh" />
          Recovered
        </span>
      ) : null}
    </div>
  );
}

function Row({
  o,
  viewers,
  manage,
  selected,
  onSelect,
  check,
  checking,
  fraudEnabled,
  fraudOff,
  onEdit,
  onMore,
  onStatusMenu,
  onStatus,
  onCourier,
  onSync,
  onUnbook,
  onFraud,
  onFraudQuick,
  onNote,
  onDups,
  metaPurchase,
  onMetaPurchase,
  copy,
}: {
  o: PanelOrderRow;
  viewers?: OrderViewer[];
  manage: boolean;
  selected: boolean;
  onSelect: () => void;
  check: FraudCheckDto | null;
  checking: boolean;
  fraudEnabled: boolean;
  fraudOff: boolean;
  onEdit: () => void;
  onMore: (el: HTMLElement) => void;
  onStatusMenu: (el: HTMLElement) => void;
  onStatus: (s: OrderStatusName) => void;
  onCourier: () => void;
  onSync: () => void;
  onUnbook: () => void;
  onFraud: () => void;
  onFraudQuick: () => void;
  onNote: () => void;
  onDups: () => void;
  metaPurchase: MetaPurchaseTrigger | null;
  onMetaPurchase: () => Promise<void>;
  copy: (t: string, done?: string) => void;
}) {
  const wa = encodeURIComponent(
    `আসসালামু আলাইকুম ${o.customerName}, Ehans Mart থেকে বলছি। আপনার অর্ডার #${o.number} (${tk(o.total)}) কনফার্ম করতে চাচ্ছি।`,
  );
  const level = check ? fraudRisk(check) : null;
  const L = level ? LEVEL[level] : null;
  const last = o.notes.last;

  let fraud: React.ReactNode;
  if (checking)
    fraud = (
      <div className="fc fc-loading">
        <span className="spin"></span>
        <span className="small muted">Checking 4 couriers…</span>
      </div>
    );
  else if (!check)
    fraud = fraudEnabled ? (
      <button type="button" className="btn sm fc-btn" onClick={onFraudQuick}>
        <Icon name="shield" />
        Check courier
      </button>
    ) : (
      <span className="muted small">{fraudOff ? 'Fraud check off' : 'Fraud check not set up'}</span>
    );
  else if (level === 'new')
    fraud = (
      <button
        type="button"
        className="fc"
        title="No courier history · click for details"
        onClick={onFraud}
      >
        <span className="fc-top">
          <span className="fc-pct" style={{ color: 'var(--info)' }}>
            New
          </span>
          <span className="fc-v" style={{ background: 'var(--info-soft)', color: 'var(--info)' }}>
            No history
          </span>
        </span>
      </button>
    );
  else
    fraud = (
      <button
        type="button"
        className="fc"
        title={`${check.successParcels} delivered · ${check.cancelledParcels} returned · click for full report`}
        onClick={onFraud}
      >
        <span className="fc-top">
          <span className="fc-pct num" style={{ color: L!.c }}>
            {check.successRatio}%
          </span>
          <span className="fc-v" style={{ background: L!.bg, color: L!.c }}>
            {L!.v}
          </span>
          <span className="fc-n num">
            {check.successParcels}/{check.totalParcels}
          </span>
        </span>
        <span className="fc-bar">
          <i style={{ width: `${check.successRatio ?? 0}%`, background: L!.c }}></i>
        </span>
      </button>
    );

  return (
    <tr
      className={`st-${o.status}${selected ? ' sel' : ''}${o.blocked ? ' isblocked' : o.duplicates.length ? ' isdup' : ''}`}
    >
      {manage ? (
        <td>
          <input
            type="checkbox"
            aria-label={`Select ${o.number}`}
            checked={selected}
            onChange={onSelect}
          />
        </td>
      ) : null}

      <td className="c-order">
        <div className="ocell">
          <div className="oid-row" style={{ justifyContent: 'space-between' }}>
            <button
              type="button"
              className="oid cname-link"
              title="Open and edit order"
              onClick={onEdit}
            >
              #{o.number}
            </button>
            <button
              type="button"
              className="ibtn sm"
              title="More actions"
              aria-label="More actions"
              onClick={(e) => onMore(e.currentTarget)}
            >
              <Icon name="more" />
            </button>
          </div>
          <div className="small muted" title={clock(o.createdAt)}>
            {ago(o.createdAt)}
          </div>
          <OrderViewersBadge viewers={viewers} />
          <SourceTags o={o} />
          <div className="ip">
            <Icon name={o.manual ? 'users' : 'globe'} />
            {o.manual ? `by ${o.createdBy ?? 'Admin'}` : (o.ipAddress ?? '—')}
          </div>
        </div>
      </td>

      <td className="c-cust">
        <div className="cname">
          <button type="button" className="cname-link" title="Open and edit order" onClick={onEdit}>
            {o.customerName}
          </button>
          {o.history ? <CustomerTag history={o.history} /> : null}
          {o.blocked ? (
            <span className="tag blocked">
              <Icon name="ban" />
              Blocked
            </span>
          ) : null}
          {o.duplicates.length ? (
            <button
              type="button"
              className="tag dup"
              title={`Duplicate: ${o.duplicates.map((n) => `#${n}`).join(', ')}. Click to see them.`}
              aria-label={`${o.duplicates.length + 1} duplicate orders`}
              onClick={onDups}
            >
              <Icon name="dup" />×{o.duplicates.length + 1}
            </button>
          ) : null}
        </div>
        <div className="phone">
          <span className="n">{fmtPhone(o.phone)}</span>
          <a
            className="ibtn sm call"
            href={`tel:+88${o.phone}`}
            title={`Call ${fmtPhone(o.phone)}`}
          >
            <Icon name="phone" />
          </a>
          <a
            className="ibtn sm wa"
            href={`https://wa.me/88${o.phone}?text=${wa}`}
            target="_blank"
            rel="noopener"
            title={`WhatsApp ${fmtPhone(o.phone)}`}
          >
            <Icon name="wa" />
          </a>
          <button
            type="button"
            className="ibtn sm"
            title="Copy number"
            aria-label="Copy number"
            onClick={() => copy(o.phone)}
          >
            <Icon name="copy" />
          </button>
        </div>
        <div className="addr">
          <Icon name="pin" />
          <span>
            {o.address}, {o.district}
          </span>
        </div>
      </td>

      <td>
        <div className="items">
          {o.items.map((i, n) => (
            <div key={n} className="it">
              <div className="thumb">{i.image ? <img src={i.image} alt="" /> : null}</div>
              <div className="nm">
                {i.name}
                {i.variantTitle || i.bundleTitle ? (
                  <span className="muted">
                    {' '}
                    ({[i.variantTitle, i.bundleTitle].filter(Boolean).join(' · ')})
                  </span>
                ) : null}
                <div className="small muted num">
                  {i.quantity} × {tk(i.unitPrice)}
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="amt-box">
          <div className="amt num">{tk(o.total)}</div>
          <div className="small muted num">
            {o.insideDhaka ? 'Inside Dhaka' : 'Outside Dhaka'} {tk(o.delivery)}
            {o.discount ? ` · Discount −${tk(o.discount)}` : ''}
          </div>
          {o.paymentStatus ? (
            <PaymentLine o={o} />
          ) : o.advance ? (
            <div className="small num" style={{ color: 'var(--ok)', fontWeight: 600 }}>
              Advance {tk(o.advance)} · collect {tk(o.due)}
            </div>
          ) : null}
        </div>
      </td>

      <td>
        {manage ? (
          <button
            type="button"
            className={`${STATUS_PILL[o.status]} status-btn`}
            onClick={(e) => onStatusMenu(e.currentTarget)}
          >
            <span className="dot"></span>
            {ORDER_STATUS_LABELS[o.status]} ▾
          </button>
        ) : (
          <span className={STATUS_PILL[o.status]}>
            <span className="dot"></span>
            {ORDER_STATUS_LABELS[o.status]}
          </span>
        )}
        {manage && TO_CONFIRM_STATUSES.includes(o.status) ? (
          <div style={{ marginTop: 8 }}>
            <div className="row" style={{ gap: 5 }}>
              <button
                type="button"
                className="btn sm ok"
                disabled={o.blocked}
                onClick={() => onStatus('confirmed')}
              >
                <Icon name="check" />
                Confirm
              </button>
              {o.status !== 'no_answer' ? (
                <button
                  type="button"
                  className="ibtn sm"
                  style={{ width: 28, height: 28 }}
                  title="Call not received"
                  onClick={() => onStatus('no_answer')}
                >
                  <Icon name="phone" />
                </button>
              ) : null}
              <button
                type="button"
                className="ibtn sm"
                style={{ width: 28, height: 28 }}
                title="Follow up later"
                onClick={() => onStatus('follow_up')}
              >
                <Icon name="hist" />
              </button>
            </div>
          </div>
        ) : manage && o.status === 'confirmed' ? (
          <div style={{ marginTop: 8 }}>
            <button type="button" className="btn sm" onClick={() => onStatus('ready')}>
              <Icon name="box" />
              Ready for delivery
            </button>
          </div>
        ) : null}
        {o.handledBy ? (
          <div className="by" title={`${o.handledBy.text} · ${clock(o.handledBy.at)}`}>
            <Avatar name={o.handledBy.name} src={o.handledBy.avatar} size={22} />
            <span>
              <b>{o.handledBy.name}</b>
              <br />
              <span className="muted">{ago(o.handledBy.at)}</span>
            </span>
          </div>
        ) : (
          <div className="by muted">
            <span className="avatar empty-av">?</span>
            <span>Not handled yet</span>
          </div>
        )}
        {/* the photo + name above already say who has it; the team only when nobody handled it yet */}
        {o.assignedTo && !o.handledBy ? (
          <div className="small muted" style={{ marginTop: 4 }}>
            Team: {o.assignedTo.name}
          </div>
        ) : null}
        {metaPurchase ? (
          <MetaPurchaseLine o={o} trigger={metaPurchase} manage={manage} onSend={onMetaPurchase} />
        ) : null}
      </td>

      <td>
        {o.courier ? (
          <div className="cour">
            <span className="clogo">
              <i style={{ background: COURIER_COLOR[o.courier.service] ?? '#5E6470' }}></i>
              {o.courier.name}
            </span>
            {o.courier.consignmentId ? (
              <span className="cn">
                CN {o.courier.consignmentId}
                <button
                  type="button"
                  className="ibtn sm"
                  aria-label="Copy CN"
                  onClick={() => copy(o.courier!.consignmentId!)}
                >
                  <Icon name="copy" />
                </button>
              </span>
            ) : null}
            {o.courier.trackingCode ? (
              <span className="small muted num">Track: {o.courier.trackingCode}</span>
            ) : null}
            {o.courier.status === 'not_found' ? (
              // the parcel was deleted in the courier's panel
              <span className="small" style={{ color: 'var(--bad)' }}>
                Not found at {o.courier.name} (deleted?)
                {manage ? (
                  <>
                    {' · '}
                    <button type="button" className="cour-sync" onClick={onUnbook}>
                      Remove booking
                    </button>
                  </>
                ) : null}
                {' · '}
                <button
                  type="button"
                  className="cour-sync"
                  title="Check the courier status now"
                  onClick={onSync}
                >
                  refresh
                </button>
              </span>
            ) : o.courier.status ? (
              <button
                type="button"
                className="cour-sync"
                title="Check the courier status now"
                onClick={onSync}
              >
                {o.courier.status.replace(/_/g, ' ')} · refresh
              </button>
            ) : null}
          </div>
        ) : !OPEN.includes(o.status) ? (
          <span className="muted small">Not sent</span>
        ) : manage ? (
          <button
            type="button"
            className="btn sm"
            disabled={o.blocked}
            title={o.blocked ? 'Customer is blocked' : undefined}
            onClick={onCourier}
          >
            <Icon name="truck" />
            Assign courier
          </button>
        ) : null}
        <div className="cell-sep"></div>
        {fraud}
      </td>

      <td>
        <button type="button" className={last ? 'note-btn has' : 'note-btn'} onClick={onNote}>
          {last ? (
            <>
              <span className="note-txt">
                {last.body.length > 60 ? `${last.body.slice(0, 60)}…` : last.body}
              </span>
              <span className="note-by">
                <span className="avs">
                  {o.notes.authors.slice(0, 4).map((a) => (
                    <Avatar key={a} name={a} size={20} />
                  ))}
                </span>
                <span>
                  {o.notes.authors.join(', ')}
                  {o.notes.count > 1 ? ` · ${o.notes.count} notes` : ''}
                </span>
              </span>
            </>
          ) : (
            <>
              <Icon name="note" />
              <span>Add note</span>
            </>
          )}
        </button>
        {o.customerNote ? (
          <p className="cust-note" title="Customer's note">
            <Icon name="msg" /> {o.customerNote}
          </p>
        ) : null}
      </td>
    </tr>
  );
}

/**
 * Returning customers only: "3 orders" = this order with the number's earlier ones here (not
 * cancelled or fake) and on the old website. A first order shows nothing.
 */
function CustomerTag({ history }: { history: CustomerHistory }) {
  const { returning, previous } = customerBadge(history);
  if (!returning) return null;
  const parts = [
    history.oldSite ? `${history.oldSite} on the old website` : '',
    history.here ? `${history.here} here` : '',
  ].filter(Boolean);
  return (
    <span
      className="tag prev"
      title={`Returning customer: order ${previous + 1} from this number (${previous} earlier: ${parts.join(', ')})`}
    >
      {previous + 1} orders
    </span>
  );
}
