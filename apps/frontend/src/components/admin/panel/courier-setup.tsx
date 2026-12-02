'use client';

import type { CourierName, CourierSettingsView, ShipmentsPage } from '@ehans/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { saveCourierPreferences } from '@/app/admin/(panel)/shipments/actions';
import { Icon } from '../demo-icon';
import { ToastProvider, useToast } from './panel-ui';

const COURIERS: { id: CourierName | 'carrybee'; name: string; color: string; eta: string }[] = [
  {
    id: 'steadfast',
    name: 'Steadfast',
    color: '#0E9F6E',
    eta: 'Inside Dhaka 24h · Outside 48–72h',
  },
  { id: 'pathao', name: 'Pathao', color: '#E5322D', eta: 'Inside Dhaka 24h · Outside 48h' },
  { id: 'carrybee', name: 'CarryBee', color: '#F2A900', eta: 'Inside Dhaka 24h · Outside 48–72h' },
];

export function CourierSetup(props: {
  view: CourierSettingsView | null;
  data: ShipmentsPage;
  manage: boolean;
}) {
  return (
    <ToastProvider>
      <Setup {...props} />
    </ToastProvider>
  );
}

/** Couriers → setup (client's final demo pageCouriersSetup). */
function Setup({
  view,
  data,
  manage,
}: {
  view: CourierSettingsView | null;
  data: ShipmentsPage;
  manage: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const on = (id: string) =>
    id === 'steadfast'
      ? !!view?.steadfast.complete
      : id === 'pathao'
        ? !!view?.pathao.complete
        : false;
  const connected = COURIERS.filter((c) => on(c.id));
  const def = view?.defaultCourier ?? (connected[0]?.id as CourierName | undefined) ?? null;
  const [defaultCourier, setDefault] = useState<CourierName | null>(def);
  const [autoSend, setAutoSend] = useState(view?.autoSend ?? false);
  const booked = (id: string) => {
    const c = data.couriers.find((x) => x.id === id);
    return c ? c.inTransit + c.delivered + c.returned : 0;
  };
  const save = (next: { defaultCourier: CourierName | null; autoSend: boolean }) =>
    start(async () => {
      const r = await saveCourierPreferences(next);
      if (!r.ok) return toast(r.error);
      setDefault(next.defaultCourier);
      setAutoSend(next.autoSend);
      toast('Saved');
      router.refresh();
    });
  const defName = COURIERS.find((c) => c.id === defaultCourier)?.name;

  return (
    <div className="rep">
      <div className="cust-hint" style={{ background: 'var(--surface-2)', color: 'var(--ink)' }}>
        <Icon name="truck" />
        <span>
          {connected.length === 0 ? (
            'No courier connected yet. Connect one to book parcels from the order list.'
          ) : connected.length === 1 ? (
            <>
              Only <b>{connected[0]!.name}</b> is connected, so every parcel is booked there.
            </>
          ) : (
            <>
              {connected.length} couriers connected. When you send orders you pick one;{' '}
              <b>{defName ?? connected[0]!.name}</b> is selected first.
            </>
          )}
        </span>
      </div>
      {view ? (
        <div className="card dc">
          <div className="dc-h">
            <h3>Sending rules</h3>
          </div>
          <div className="grid2">
            <label className="fl">
              Default courier
              <select
                className="inp"
                value={defaultCourier ?? ''}
                disabled={!manage || pending || !connected.length}
                onChange={(e) =>
                  save({
                    defaultCourier: (e.target.value || null) as CourierName | null,
                    autoSend: e.target.value === 'steadfast' ? autoSend : false,
                  })
                }
              >
                {connected.length ? null : <option value="">No courier connected</option>}
                {connected.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <span className="hint-t">Selected first when more than one is connected</span>
            </label>
            <label className="tg-row" style={{ alignSelf: 'center' }}>
              <div>
                <b>Send confirmed orders automatically</b>
                <div className="small muted">
                  {defaultCourier === 'steadfast' && on('steadfast')
                    ? 'Books the parcel with Steadfast as soon as an order is confirmed'
                    : 'Works with Steadfast as the default (Pathao needs an area picked per order)'}
                </div>
              </div>
              <span className="tg">
                <input
                  type="checkbox"
                  checked={autoSend}
                  disabled={
                    !manage || pending || defaultCourier !== 'steadfast' || !on('steadfast')
                  }
                  onChange={(e) => save({ defaultCourier, autoSend: e.target.checked })}
                />
                <span></span>
              </span>
            </label>
          </div>
        </div>
      ) : (
        <p className="small muted" style={{ margin: 0 }}>
          Courier keys and rules are in Settings, which your account can&apos;t open.
        </p>
      )}
      <div className="cour-grid">
        {COURIERS.map((c) => {
          const ok = on(c.id);
          const soon = c.id === 'carrybee';
          return (
            <div className={`card cour ${ok ? 'on' : ''}`} key={c.id}>
              <div className="row" style={{ gap: 10 }}>
                <span className="cl" style={{ background: c.color }}>
                  {c.name[0]}
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <b>{c.name}</b>
                  <div className="small muted ell">{c.eta}</div>
                </div>
                {ok ? (
                  <span className="pill t-confirmed">
                    <span className="dot"></span>Connected
                  </span>
                ) : (
                  <span className="pill t-returned">{soon ? 'Coming later' : 'Not connected'}</span>
                )}
              </div>
              <div className="small muted">
                {soon ? (
                  'CarryBee booking isn’t built yet: it needs their merchant API documentation.'
                ) : ok ? (
                  <>
                    {(c.id === 'steadfast' ? view?.steadfast.fromEnv : view?.pathao.fromEnv)
                      ? 'Keys from the server · '
                      : ''}
                    {c.id === 'pathao' && view?.pathao.sandbox ? 'Test mode · ' : ''}
                    {booked(c.id)} parcels booked
                    {defaultCourier === c.id ? (
                      <>
                        {' · '}
                        <b style={{ color: 'var(--ink)' }}>Default</b>
                      </>
                    ) : null}
                  </>
                ) : (
                  `Add the API details from your ${c.name} merchant panel`
                )}
              </div>
              {soon || !view ? null : (
                <div className="row" style={{ gap: 6 }}>
                  <Link className={`btn sm ${ok ? '' : 'dark-b'}`} href="/admin/settings/couriers">
                    <Icon name={ok ? 'gear' : 'plus'} />
                    {ok ? 'Settings' : 'Connect'}
                  </Link>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
