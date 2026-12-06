'use client';

import {
  COURIERS_WITH_WEIGHT,
  type CourierName,
  type CourierSettingsView,
  type ShipmentsPage,
} from '@ehans/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import {
  removeCourierKeys,
  saveCarrybee,
  saveCourierDefaults,
  savePathao,
  saveSteadfast,
  setCourierWebhook,
  testCourier,
} from '@/app/admin/(panel)/settings/couriers/actions';
import { saveCourierPreferences } from '@/app/admin/(panel)/shipments/actions';
import { getPublicEnv } from '@/lib/env';
import { Icon } from '../demo-icon';
import { ago, Modal, ToastProvider, useCopy, useToast } from './panel-ui';

const COURIERS: { id: CourierName; name: string; color: string; eta: string }[] = [
  {
    id: 'steadfast',
    name: 'Steadfast',
    color: '#0E9F6E',
    eta: 'Inside Dhaka 24h · Outside 48–72h',
  },
  { id: 'pathao', name: 'Pathao', color: '#E5322D', eta: 'Inside Dhaka 24h · Outside 48h' },
  { id: 'carrybee', name: 'CarryBee', color: '#F2A900', eta: 'Inside Dhaka 24h · Outside 48–72h' },
];
const NAME: Record<CourierName, string> = {
  steadfast: 'Steadfast',
  pathao: 'Pathao',
  carrybee: 'CarryBee',
};
/** Couriers that book without an area picked by hand (auto-send, bulk). */
const AUTO_OK: CourierName[] = ['steadfast', 'carrybee'];

/** Where the courier pushes delivery status (the API's public address). */
const webhookUrl = (id: CourierName) =>
  `${getPublicEnv().NEXT_PUBLIC_API_URL.replace(/\/+$/, '')}/webhooks/couriers/${id}`;

const connectedOf = (view: CourierSettingsView | null, id: CourierName) => !!view?.[id].complete;
const fromEnvOf = (view: CourierSettingsView, id: CourierName) =>
  id === 'carrybee' ? false : view[id].fromEnv;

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
  const connected = COURIERS.filter((c) => connectedOf(view, c.id));
  const def = view?.defaultCourier ?? connected[0]?.id ?? null;
  const [defaultCourier, setDefault] = useState<CourierName | null>(def);
  const [autoSend, setAutoSend] = useState(view?.autoSend ?? false);
  const [setup, setSetup] = useState<CourierName | null>(null);
  const [sure, setSure] = useState<CourierName | null>(null);

  const disconnect = (id: CourierName) =>
    start(async () => {
      const r = await removeCourierKeys(id);
      setSure(null);
      if (!r.ok) return toast(r.errors.join(' '));
      toast(
        r.data[id].complete
          ? 'Saved keys removed; the server’s own keys still apply'
          : `${NAME[id]} disconnected`,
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
  const defName = defaultCourier ? NAME[defaultCourier] : undefined;
  const autoPossible =
    !!defaultCourier && AUTO_OK.includes(defaultCourier) && connectedOf(view, defaultCourier);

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
                onChange={(e) => {
                  const next = (e.target.value || null) as CourierName | null;
                  save({
                    defaultCourier: next,
                    autoSend: next && AUTO_OK.includes(next) ? autoSend : false,
                  });
                }}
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
                  {autoPossible
                    ? `Books the parcel with ${defName} as soon as an order is confirmed`
                    : 'Works with Steadfast or CarryBee as the default (Pathao needs an area picked per order)'}
                </div>
              </div>
              <span className="tg">
                <input
                  type="checkbox"
                  checked={autoSend}
                  disabled={!manage || pending || !autoPossible}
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
          const ok = connectedOf(view, c.id);
          const hook = view?.webhooks[c.id];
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
                  <span className="pill t-returned">Not connected</span>
                )}
              </div>
              <div className="small muted">
                {ok && view ? (
                  <>
                    {fromEnvOf(view, c.id) ? 'Keys from the server · ' : ''}
                    {c.id !== 'steadfast' && view[c.id].sandbox ? 'Test mode · ' : ''}
                    {booked(c.id)} parcels booked
                    {hook?.secret ? ' · Status updates on' : ''}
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
              {!view ? null : (
                <div className="row" style={{ gap: 6 }}>
                  {manage ? (
                    <button
                      type="button"
                      className={`btn sm ${ok ? '' : 'dark-b'}`}
                      onClick={() => setSetup(c.id)}
                    >
                      <Icon name={ok ? 'gear' : 'plus'} />
                      {ok ? 'Settings' : 'Connect'}
                    </button>
                  ) : null}
                  {manage && ok && !fromEnvOf(view, c.id) ? (
                    <button
                      type="button"
                      className="btn sm ghost"
                      disabled={pending}
                      onClick={() => (sure === c.id ? disconnect(c.id) : setSure(c.id))}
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

function Plain({
  label,
  value,
  onChange,
  max = 200,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  max?: number;
}) {
  return (
    <label className="fl">
      {label}
      <input
        className="inp"
        maxLength={max}
        value={value}
        placeholder={`Paste ${label.toLowerCase()}`}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

/** Where to paste the webhook in each courier's merchant panel. */
const WEBHOOK_HELP: Record<CourierName, string> = {
  steadfast:
    'Steadfast merchant panel → API → Webhook: paste the URL, and the secret as the Bearer token.',
  pathao:
    'Pathao merchant panel → Developers API → Webhook Integration: paste the URL and the secret.',
  carrybee: 'CarryBee merchant panel → API Integration → Webhook: paste the URL and the secret.',
};

/**
 * Couriers → Connect / Settings popup (demo openCourSetup): keys, booking defaults (weight,
 * rider note) and the status webhook. Same API as Settings → Couriers.
 */
function ConnectModal({
  id,
  view: initialView,
  onClose,
  onSaved,
}: {
  id: CourierName;
  view: CourierSettingsView;
  onClose: () => void;
  onSaved: (name: string) => void;
}) {
  const name = NAME[id];
  const copy = useCopy();
  const [view, setView] = useState(initialView);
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
  const [cb, setCb] = useState({
    clientId: view.carrybee.clientId,
    clientContext: view.carrybee.clientContext,
    storeId: view.carrybee.storeId,
    sandbox: view.carrybee.sandbox,
    clientSecret: '',
  });
  const [weight, setWeight] = useState(String(view.defaults[id].weightKg));
  const [note, setNote] = useState(view.defaults[id].note);
  const current = view[id];
  const hook = view.webhooks[id];
  const sandbox = id === 'pathao' ? pa.sandbox : id === 'carrybee' ? cb.sandbox : null;
  const setSandbox = (v: boolean) =>
    id === 'pathao' ? setPa({ ...pa, sandbox: v }) : setCb({ ...cb, sandbox: v });

  const test = () =>
    start(async () => {
      const r = await testCourier(id);
      setMsg(r.ok ? { ok: true, text: r.data.message } : { ok: false, text: r.errors.join(' ') });
    });

  const webhook = (on: boolean) =>
    start(async () => {
      setMsg(null);
      const r = await setCourierWebhook(id, on);
      if (!r.ok) return setMsg({ ok: false, text: r.errors.join(' ') });
      setView(r.data);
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
          : id === 'pathao'
            ? await savePathao({
                clientId: pa.clientId.trim(),
                username: pa.username.trim(),
                storeId: pa.storeId.trim(),
                sandbox: pa.sandbox,
                clientSecret: pa.clientSecret.trim() || null,
                password: pa.password || null,
              })
            : await saveCarrybee({
                clientId: cb.clientId.trim(),
                clientContext: cb.clientContext.trim(),
                storeId: cb.storeId.trim(),
                sandbox: cb.sandbox,
                clientSecret: cb.clientSecret.trim() || null,
              });
      if (!r.ok) return setMsg({ ok: false, text: r.errors.join(' ') });
      const d = await saveCourierDefaults(id, {
        weightKg: Number(weight) || 0.5,
        note: note.trim(),
      });
      if (!d.ok) return setMsg({ ok: false, text: d.errors.join(' ') });
      setView(d.data);
      if (!d.data[id].complete) {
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
        {sandbox !== null ? (
          <div className="seg" style={{ alignSelf: 'flex-start' }}>
            <button type="button" className={sandbox ? '' : 'on'} onClick={() => setSandbox(false)}>
              Live
            </button>
            <button type="button" className={sandbox ? 'on' : ''} onClick={() => setSandbox(true)}>
              Test (sandbox)
            </button>
          </div>
        ) : null}
        {id !== 'carrybee' && view[id].fromEnv ? (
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
        ) : id === 'pathao' ? (
          <div className="grid2">
            <Plain
              label="Client ID"
              value={pa.clientId}
              onChange={(v) => setPa({ ...pa, clientId: v })}
            />
            <Secret
              label="Client secret"
              hint={view.pathao.clientSecretHint}
              value={pa.clientSecret}
              onChange={(v) => setPa({ ...pa, clientSecret: v })}
            />
            <Plain
              label="Login email"
              value={pa.username}
              onChange={(v) => setPa({ ...pa, username: v })}
            />
            <Secret
              label="Password"
              hint={view.pathao.passwordHint}
              value={pa.password}
              onChange={(v) => setPa({ ...pa, password: v })}
            />
            <Plain
              label="Store ID"
              max={20}
              value={pa.storeId}
              onChange={(v) => setPa({ ...pa, storeId: v })}
            />
          </div>
        ) : (
          <div className="grid2">
            <Plain
              label="Client ID"
              value={cb.clientId}
              onChange={(v) => setCb({ ...cb, clientId: v })}
            />
            <Secret
              label="Client secret"
              hint={view.carrybee.clientSecretHint}
              value={cb.clientSecret}
              onChange={(v) => setCb({ ...cb, clientSecret: v })}
            />
            <Plain
              label="Client context"
              value={cb.clientContext}
              onChange={(v) => setCb({ ...cb, clientContext: v })}
            />
            <Plain
              label="Store ID"
              max={20}
              value={cb.storeId}
              onChange={(v) => setCb({ ...cb, storeId: v })}
            />
          </div>
        )}

        <div className="grid2">
          {COURIERS_WITH_WEIGHT.includes(id) ? (
            <label className="fl">
              Default parcel weight (kg)
              <input
                className="inp num"
                inputMode="decimal"
                value={weight}
                onChange={(e) => setWeight(e.target.value.replace(/[^\d.]/g, ''))}
              />
            </label>
          ) : null}
          <label className="fl">
            Default note for rider
            <input
              className="inp"
              maxLength={250}
              value={note}
              placeholder="e.g. Call before delivery"
              onChange={(e) => setNote(e.target.value)}
            />
            <span className="hint-t">Used when the order has no note of its own</span>
          </label>
        </div>

        <label className="fl">
          Webhook URL
          <div className="row" style={{ gap: 6 }}>
            <input className="inp" readOnly value={webhookUrl(id)} />
            <button
              type="button"
              className="btn sm"
              onClick={() => copy(webhookUrl(id), 'Webhook URL copied')}
            >
              <Icon name="copy" />
              Copy
            </button>
          </div>
          <span className="hint-t">
            Paste this in {name}&apos;s webhook settings so delivery status updates here by itself
          </span>
        </label>
        <label className="fl">
          <span>
            Webhook secret{' '}
            {hook.secret ? (
              <span className="pill t-confirmed">
                {hook.lastAt
                  ? `Last update ${ago(hook.lastAt)}`
                  : 'On · waiting for the first update'}
              </span>
            ) : (
              <span className="pill t-returned">Off</span>
            )}
          </span>
          {hook.secret ? (
            <div className="row" style={{ gap: 6 }}>
              <input className="inp mono" readOnly value={hook.secret} />
              <button
                type="button"
                className="btn sm"
                onClick={() => copy(hook.secret!, 'Webhook secret copied')}
              >
                <Icon name="copy" />
                Copy
              </button>
              <button
                type="button"
                className="btn sm"
                disabled={pending}
                onClick={() => webhook(true)}
              >
                New
              </button>
              <button
                type="button"
                className="btn sm ghost"
                disabled={pending}
                onClick={() => webhook(false)}
              >
                Off
              </button>
            </div>
          ) : (
            <div className="row" style={{ gap: 6 }}>
              <button
                type="button"
                className="btn sm"
                disabled={pending}
                onClick={() => webhook(true)}
              >
                <Icon name="plus" />
                Make a webhook secret
              </button>
            </div>
          )}
          <span className="hint-t">{WEBHOOK_HELP[id]}</span>
        </label>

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
