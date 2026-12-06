'use client';

import {
  type IncompletePage,
  type IncompleteRow,
  type IncompleteState,
  PANEL_DATE_RANGES,
  type PanelDateRange,
  type PanelStaff,
} from '@ehans/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { incompleteCalled, incompleteDelete } from '@/app/admin/(panel)/orders/panel-actions';
import { useStoreSettings } from '@/components/store/providers/store-settings';
import { type DemoIconName, Icon } from '../demo-icon';
import { emptySeed, feeFor, OrderFormModal } from './order-form-modal';
import { ConfirmModal } from './order-modals';
import { ago, Avatar, clock, fmtPhone, tk, ToastProvider, useCopy, useToast } from './panel-ui';

const STATE: Record<IncompleteState, [string, string]> = {
  new: ['Not contacted', 't-new'],
  called: ['Called', 't-hold'],
  recovered: ['Recovered', 't-confirmed'],
};
const short = (id: string) => id.replace(/-/g, '').slice(-6).toUpperCase();

export function IncompletePanel(props: {
  data: IncompletePage;
  state: IncompleteState | 'all';
  date: PanelDateRange;
  from?: string;
  to?: string;
  staff: PanelStaff[];
  manage: boolean;
}) {
  return (
    <ToastProvider>
      <Panel {...props} />
    </ToastProvider>
  );
}

function Panel({
  data,
  state,
  date,
  from,
  to,
  staff,
  manage,
}: {
  data: IncompletePage;
  state: IncompleteState | 'all';
  date: PanelDateRange;
  from?: string;
  to?: string;
  staff: PanelStaff[];
  manage: boolean;
}) {
  const store = useStoreSettings();
  const router = useRouter();
  const toast = useToast();
  const copy = useCopy();
  const [, start] = useTransition();
  const [making, setMaking] = useState<IncompleteRow | null>(null);
  const [deleting, setDeleting] = useState<IncompleteRow | null>(null);

  const go = (change: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const next = { state, date, from, to, ...change };
    for (const [k, v] of Object.entries(next))
      if (v && !(k === 'state' && v === 'all') && !(k === 'date' && v === 'all')) p.set(k, v);
    start(() => router.push(`/admin/orders/incomplete${p.size ? `?${p}` : ''}`));
  };
  const refresh = () => start(() => router.refresh());
  const k = data.kpis;
  const kpis: { l: string; v: string; h: string; c: string; i: DemoIconName }[] = [
    {
      l: 'Incomplete checkouts',
      v: String(k.total),
      h: `${PANEL_DATE_RANGES[date]} · ${tk(k.cartValue)} in carts`,
      c: 'var(--brand)',
      i: 'cartx',
    },
    {
      l: 'Not contacted',
      v: String(k.notContacted),
      h: 'Call these first',
      c: 'var(--info)',
      i: 'phone',
    },
    {
      l: 'Recovered',
      v: String(k.recovered),
      h: `${k.total ? Math.round((k.recovered / k.total) * 100) : 0}% turned into orders · ${tk(k.recoveredValue)}`,
      c: 'var(--ok)',
      i: 'check',
    },
    {
      l: 'Value at stake',
      v: tk(k.atStake),
      h: 'Products left in carts',
      c: 'var(--warn)',
      i: 'cash',
    },
  ];
  const tabs = [
    ['all', 'All'],
    ['new', 'Not contacted'],
    ['called', 'Called'],
    ['recovered', 'Recovered'],
  ] as const;

  return (
    <>
      <div className="kpis" style={{ gridTemplateColumns: 'repeat(4,minmax(0,1fr))' }}>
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

      <div className="pin-head">
        <div className="toolbar">
          <div className="tabs" style={{ margin: 0, flex: 1 }} role="tablist" aria-label="State">
            {tabs.map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={state === key}
                className={state === key ? 'on' : ''}
                onClick={() => go({ state: key })}
              >
                {label}
                <span className="c">{data.counts[key]}</span>
              </button>
            ))}
          </div>
          <span className="date-pick">
            <select
              className="inp"
              aria-label="Date"
              value={date}
              onChange={(e) => go({ date: e.target.value, from: undefined, to: undefined })}
            >
              {Object.entries(PANEL_DATE_RANGES).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
            {date === 'custom' ? (
              <span className="range">
                <input
                  className="inp"
                  type="date"
                  aria-label="From date"
                  defaultValue={from}
                  onChange={(e) => go({ from: e.target.value || undefined })}
                />
                <span className="muted small">to</span>
                <input
                  className="inp"
                  type="date"
                  aria-label="To date"
                  defaultValue={to}
                  onChange={(e) => go({ to: e.target.value || undefined })}
                />
              </span>
            ) : null}
          </span>
        </div>
      </div>

      <div className="ot-wrap">
        <div className="tbl-wrap">
          <table className="ot cards" style={{ minWidth: 1000 }}>
            <thead>
              <tr>
                <th>Checkout</th>
                <th>Customer</th>
                <th>Cart</th>
                <th>Value</th>
                <th>Stopped at</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.items.length ? (
                data.items.map((i) => (
                  <tr key={i.id}>
                    <td>
                      <div className="oid">#{short(i.id)}</div>
                      <div className="small muted" title={clock(i.createdAt)}>
                        {ago(i.createdAt)}
                      </div>
                    </td>
                    <td>
                      <div className="cname">
                        {i.name ?? (
                          <span className="muted" style={{ fontWeight: 500 }}>
                            {i.pastName ? (
                              <>
                                {i.pastName} <span className="small">(from past order)</span>
                              </>
                            ) : (
                              'Name not given'
                            )}
                          </span>
                        )}
                        {i.pastOrders ? (
                          <Link
                            href={`/admin/customers/${i.phone}`}
                            className="tag prev-btn"
                            title="Ordered before · click to see past orders"
                            aria-label={`${i.pastOrders} past orders`}
                          >
                            <Icon name="hist" />
                            {i.pastOrders}
                          </Link>
                        ) : null}
                      </div>
                      <div className="phone">
                        <span className="n">{fmtPhone(i.phone)}</span>
                        <a className="ibtn sm call" href={`tel:+88${i.phone}`} title="Call">
                          <Icon name="phone" />
                        </a>
                        <a
                          className="ibtn sm wa"
                          href={`https://wa.me/88${i.phone}?text=${encodeURIComponent('আসসালামু আলাইকুম, Ehans Mart থেকে বলছি। আপনার অর্ডারটি সম্পূর্ণ হয়নি, আমরা কি সাহায্য করতে পারি?')}`}
                          target="_blank"
                          rel="noopener"
                          title="WhatsApp"
                        >
                          <Icon name="wa" />
                        </a>
                        <button
                          type="button"
                          className="ibtn sm"
                          title="Copy"
                          aria-label="Copy number"
                          onClick={() => copy(i.phone)}
                        >
                          <Icon name="copy" />
                        </button>
                      </div>
                      <div className="addr">
                        {i.address ? (
                          <>
                            <Icon name="pin" /> {i.address}
                          </>
                        ) : (
                          'Address not given'
                        )}
                      </div>
                    </td>
                    <td>
                      <div className="items">
                        {i.items.map((x, n) => (
                          <div key={n} className="it">
                            <div className="thumb">
                              {x.image ? <img src={x.image} alt="" /> : null}
                            </div>
                            <div className="nm">
                              {x.name}
                              {x.variantTitle ? (
                                <span className="muted"> ({x.variantTitle})</span>
                              ) : null}
                              <div className="small muted">
                                {x.quantity} × {tk(x.unitPrice)}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </td>
                    <td>
                      <div className="amt num">{tk(i.value)}</div>
                    </td>
                    <td>
                      <span className="pill t-returned">{i.step}</span>
                    </td>
                    <td>
                      <span className={`pill ${STATE[i.state][1]}`}>
                        <span className="dot"></span>
                        {STATE[i.state][0]}
                      </span>
                      {i.handledBy ? (
                        <div
                          className="by"
                          title={`${STATE[i.state][0]} by ${i.handledBy.name} · ${clock(i.handledBy.at)}`}
                        >
                          <Avatar name={i.handledBy.name} src={i.handledBy.avatar} size={22} />
                          <span>
                            by <b>{i.handledBy.name}</b>
                            <br />
                            <span className="muted">{ago(i.handledBy.at)}</span>
                          </span>
                        </div>
                      ) : null}
                      {i.orderNumber ? (
                        <div className="small" style={{ marginTop: 4, fontWeight: 700 }}>
                          #{i.orderNumber}
                        </div>
                      ) : null}
                    </td>
                    <td>
                      {manage ? (
                        <div className="acts">
                          {i.state !== 'recovered' ? (
                            <>
                              <button
                                type="button"
                                className="btn sm primary"
                                onClick={() => setMaking(i)}
                              >
                                <Icon name="plus" />
                                Make order
                              </button>
                              {i.state === 'new' ? (
                                <button
                                  type="button"
                                  className="btn sm"
                                  onClick={async () => {
                                    const r = await incompleteCalled(i.id);
                                    toast(r.ok ? 'Marked as called' : r.error);
                                    if (r.ok) refresh();
                                  }}
                                >
                                  <Icon name="phone" />
                                  Mark called
                                </button>
                              ) : null}
                            </>
                          ) : null}
                          <button
                            type="button"
                            className="ibtn red"
                            title="Delete"
                            aria-label="Delete"
                            onClick={() => setDeleting(i)}
                          >
                            <Icon name="trash" />
                          </button>
                        </div>
                      ) : null}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7}>
                    <div className="empty">Nothing here.</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {making ? (
        <OrderFormModal
          number={null}
          staff={staff}
          seed={emptySeed(store, {
            customerName: making.name ?? making.pastName ?? '',
            phone: making.phone,
            address: making.address ?? '',
            district: making.district ?? 'dhaka',
            delivery: feeFor(making.district ?? 'dhaka', store),
            source: 'Phone call',
            status: 'confirmed',
            recoveredFromId: making.id,
            items: making.items.map((x) => ({
              productId: x.productId,
              variantId: x.variantId,
              name: x.name,
              variantTitle: x.variantTitle,
              image: x.image ?? null,
              unitPrice: x.unitPrice,
              quantity: x.quantity,
            })),
          })}
          onClose={() => setMaking(null)}
          onSaved={(number) => {
            setMaking(null);
            toast(`Order #${number} created from the incomplete checkout`);
            refresh();
          }}
        />
      ) : null}
      {deleting ? (
        <ConfirmModal
          title="Delete this incomplete checkout?"
          text={`${deleting.name ?? fmtPhone(deleting.phone)} · ${tk(deleting.value)}. This removes the saved details for good.`}
          confirm="Delete"
          danger
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            const r = await incompleteDelete(deleting.id);
            toast(r.ok ? 'Deleted' : r.error);
            setDeleting(null);
            if (r.ok) refresh();
          }}
        />
      ) : null}
    </>
  );
}
