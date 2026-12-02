'use client';

import type { CourierName, CourierSettingsView, ShipmentsPage } from '@ehans/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import {
  removeCourierKeys,
  savePathao,
  saveSteadfast,
  testCourier,
} from '@/app/admin/(panel)/settings/couriers/actions';
import { saveCourierPreferences } from '@/app/admin/(panel)/shipments/actions';
import { Icon } from '../demo-icon';
import { Modal, ToastProvider, useToast } from './panel-ui';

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
  const [setup, setSetup] = useState<CourierName | null>(null);
  const [sure, setSure] = useState<CourierName | null>(null);
  const disconnect = (id: CourierName) =>
    start(async () => {
      const r = await removeCourierKeys(id);
      setSure(null);
      if (!r.ok) return toast(r.errors.join(' '));
      const still = id === 'steadfast' ? r.data.steadfast.complete : r.data.pathao.complete;
      toast(
        still
          ? 'Saved keys removed; the server’s own keys still apply'
          : `${id === 'steadfast' ? 'Steadfast' : 'Pathao'} disconnected`,
      );
      router.refresh();
    });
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
                  {manage ? (
                    <button
                      type="button"
                      className={`btn sm ${ok ? '' : 'dark-b'}`}
                      onClick={() => setSetup(c.id as CourierName)}
                    >
                      <Icon name={ok ? 'gear' : 'plus'} />
                      {ok ? 'Settings' : 'Connect'}
                    </button>
                  ) : null}
                  {manage &&
                  ok &&
                  !(c.id === 'steadfast' ? view.steadfast : view.pathao).fromEnv ? (
                    <button
                      type="button"
                      className="btn sm ghost"
                      disabled={pending}
                      onClick={() =>
                        sure === c.id
                          ? disconnect(c.id as CourierName)
                          : setSure(c.id as CourierName)
                      }
                    >
                      {sure === c.id ? 'Click again to disconnect' : 'Disconnect'}
                    </button>
                  ) : null}
                  <span style={{ flex: 1 }}></span>
                  <Link className="small" href="/admin/settings/couriers">
                    Settings page
                  </Link>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {setup && view ? (
        <ConnectModal
          id={setup}
          view={view}
          onClose={() => setSetup(null)}
          onSaved={(name) => {
            setSetup(null);
            toast(`${name} connected`);
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}

/** Secret field with show / hide (demo sec-wrap); empty = keep the saved one. */
function Secret({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint: string | null;
  value: string;
  onChange: (v: string) => void;
}) {
  const [show, setShow] = useState(false);
  return (
    <label className="fl">
      <span>
        {label} {hint ? <span className="pill t-confirmed">{hint}</span> : null}
      </span>
      <div className="row" style={{ gap: 6 }}>
        <input
          className="inp"
          type={show ? 'text' : 'password'}
          autoComplete="off"
          maxLength={300}
          value={value}
          placeholder={hint ? 'Leave empty to keep the saved one' : `Paste ${label.toLowerCase()}`}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          className="ibtn sm"
          aria-label="Show or hide"
          title="Show / hide"
          onClick={() => setShow(!show)}
        >
          <Icon name="lock" />
        </button>
      </div>
    </label>
  );
}

/** Couriers → Connect / Settings popup (demo openCourSetup); same API as Settings → Couriers. */
function ConnectModal({
  id,
  view,
  onClose,
  onSaved,
}: {
  id: CourierName;
  view: CourierSettingsView;
  onClose: () => void;
  onSaved: (name: string) => void;
}) {
  const name = id === 'steadfast' ? 'Steadfast' : 'Pathao';
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [sf, setSf] = useState({ apiKey: '', secretKey: '' });
  const [pa, setPa] = useState({
    clientId: view.pathao.clientId,
    username: view.pathao.username,
    storeId: view.pathao.storeId,
    sandbox: view.pathao.sandbox,
    clientSecret: '',
    password: '',
  });
  const current = id === 'steadfast' ? view.steadfast : view.pathao;

  const test = () =>
    start(async () => {
      const r = await testCourier(id);
      setMsg(r.ok ? { ok: true, text: r.data.message } : { ok: false, text: r.errors.join(' ') });
    });

  const save = () =>
    start(async () => {
      setMsg(null);
      const r =
        id === 'steadfast'
          ? await saveSteadfast({
              apiKey: sf.apiKey.trim() || null,
              secretKey: sf.secretKey.trim() || null,
            })
          : await savePathao({
              clientId: pa.clientId.trim(),
              username: pa.username.trim(),
              storeId: pa.storeId.trim(),
              sandbox: pa.sandbox,
              clientSecret: pa.clientSecret.trim() || null,
              password: pa.password || null,
            });
      if (!r.ok) return setMsg({ ok: false, text: r.errors.join(' ') });
      const complete = id === 'steadfast' ? r.data.steadfast.complete : r.data.pathao.complete;
      if (!complete) {
        return setMsg({ ok: false, text: 'Saved, but some details are still missing.' });
      }
      // check the saved keys with the courier before calling it connected
      const t = await testCourier(id);
      if (!t.ok) {
        return setMsg({ ok: false, text: `Saved, but the test failed: ${t.errors.join(' ')}` });
      }
      onSaved(name);
    });

  return (
    <Modal
      title={`${name} integration`}
      subtitle={`Paste the details from your ${name} merchant panel`}
      size="mid"
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="btn"
            disabled={pending || !current.complete}
            title={current.complete ? 'Test the saved details' : 'Save first'}
            onClick={test}
          >
            <Icon name="refresh" />
            Test connection
          </button>
          <span style={{ flex: 1 }}></span>
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn primary" disabled={pending} onClick={save}>
            <Icon name="check" />
            {pending ? 'Checking…' : 'Save & connect'}
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {id === 'pathao' ? (
          <div className="seg" style={{ alignSelf: 'flex-start' }}>
            <button
              type="button"
              className={pa.sandbox ? '' : 'on'}
              onClick={() => setPa({ ...pa, sandbox: false })}
            >
              Live
            </button>
            <button
              type="button"
              className={pa.sandbox ? 'on' : ''}
              onClick={() => setPa({ ...pa, sandbox: true })}
            >
              Test (sandbox)
            </button>
          </div>
        ) : null}
        {current.fromEnv ? (
          <div
            className="cust-hint"
            style={{ background: 'var(--surface-2)', color: 'var(--ink)' }}
          >
            <Icon name="alert" />
            <span>The keys in use come from the server. Anything saved here replaces them.</span>
          </div>
        ) : null}
        {id === 'steadfast' ? (
          <div className="grid2">
            <Secret
              label="API key"
              hint={view.steadfast.apiKeyHint}
              value={sf.apiKey}
              onChange={(v) => setSf({ ...sf, apiKey: v })}
            />
            <Secret
              label="Secret key"
              hint={view.steadfast.secretKeyHint}
              value={sf.secretKey}
              onChange={(v) => setSf({ ...sf, secretKey: v })}
            />
          </div>
        ) : (
          <div className="grid2">
            <label className="fl">
              Client ID
              <input
                className="inp"
                maxLength={200}
                value={pa.clientId}
                placeholder="Paste client id"
                onChange={(e) => setPa({ ...pa, clientId: e.target.value })}
              />
            </label>
            <Secret
              label="Client secret"
              hint={view.pathao.clientSecretHint}
              value={pa.clientSecret}
              onChange={(v) => setPa({ ...pa, clientSecret: v })}
            />
            <label className="fl">
              Login email
              <input
                className="inp"
                maxLength={200}
                value={pa.username}
                placeholder="Paste login email"
                onChange={(e) => setPa({ ...pa, username: e.target.value })}
              />
            </label>
            <Secret
              label="Password"
              hint={view.pathao.passwordHint}
              value={pa.password}
              onChange={(v) => setPa({ ...pa, password: v })}
            />
            <label className="fl">
              Store ID
              <input
                className="inp"
                maxLength={50}
                value={pa.storeId}
                placeholder="Paste store id"
                onChange={(e) => setPa({ ...pa, storeId: e.target.value })}
              />
            </label>
          </div>
        )}
        {msg ? (
          <div
            className="cust-hint"
            role="status"
            style={
              msg.ok
                ? { background: 'var(--ok-soft)', color: 'var(--ok)' }
                : { background: 'var(--bad-soft)', color: 'var(--bad)' }
            }
          >
            <Icon name={msg.ok ? 'check' : 'alert'} />
            <span>{msg.text}</span>
          </div>
        ) : null}
        <span className="small muted">
          The same details are on the{' '}
          <Link href="/admin/settings/couriers">Settings → Couriers</Link> page.
        </span>
      </div>
    </Modal>
  );
}
