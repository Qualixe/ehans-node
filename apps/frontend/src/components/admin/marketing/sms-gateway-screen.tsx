'use client';

import {
  SMS_EVENT_LABELS,
  SMS_EVENTS,
  SMS_LIMITS,
  SMS_PLACEHOLDERS,
  type SmsEvent,
  type SmsOverview,
  smsParts,
  type SmsTemplate,
  SMS_GATEWAYS,
  type SmsGatewayId,
} from '@ehans/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import {
  removeSmsKey,
  saveSmsSettings,
  saveSmsGateway,
  sendTestSms,
  setSmsProvider,
} from '@/app/admin/(panel)/settings/sms/actions';
import { Icon } from '../demo-icon';
import { ago, tk, ToastProvider, useToast } from '../panel/panel-ui';

const KIND: Record<string, string> = {
  placed: 'Order placed',
  confirmed: 'Confirmed',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  manual: 'Manual',
  test: 'Test',
  campaign: 'SMS campaign',
};

export function SmsGatewayScreen(props: { data: SmsOverview; readOnly: boolean }) {
  return (
    <ToastProvider>
      <Screen {...props} />
    </ToastProvider>
  );
}

/** Marketing → SMS gateway (client's final demo mkSmsGw) + order messages and the SMS log. */
function Screen({ data, readOnly }: { data: SmsOverview; readOnly: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [view, setView] = useState(data.settings);
  const [enabled, setEnabled] = useState(data.settings.enabled);
  const [apiKey, setApiKey] = useState('');
  const [senderId, setSenderId] = useState(data.settings.senderId);
  const [templates, setTemplates] = useState(data.settings.templates);
  const [error, setError] = useState<string | null>(null);
  const [testPhone, setTestPhone] = useState('');
  const [test, setTest] = useState<{ ok: boolean; text: string } | null>(null);
  const [sure, setSure] = useState(false);
  const bulkConnected = view.apiKeySet && !!view.senderId;
  const active = view.provider === 'bulksmsbd' && bulkConnected;

  const makeActive = (id: SmsGatewayId) =>
    start(async () => {
      setError(null);
      const r = await setSmsProvider(id);
      if (!r.ok) return setError(r.errors.join(' '));
      setView(r.data);
      toast('Active SMS gateway changed');
      router.refresh();
    });

  const setTemplate = (e: SmsEvent, patch: Partial<SmsTemplate>) =>
    setTemplates((t) => ({ ...t, [e]: { ...t[e], ...patch } }));

  const save = () => {
    setError(null);
    start(async () => {
      const r = await saveSmsSettings({ enabled, apiKey, senderId, templates });
      if (!r.ok) return setError(r.errors.join(' '));
      setView(r.data);
      setApiKey('');
      toast('SMS settings saved');
      router.refresh();
    });
  };

  const remove = () => {
    if (!sure) return setSure(true);
    setSure(false);
    setError(null);
    start(async () => {
      const r = await removeSmsKey();
      if (!r.ok) return setError(r.errors.join(' '));
      setView(r.data);
      setEnabled(false);
      toast('API key removed; order SMS stopped');
      router.refresh();
    });
  };

  const sendTest = (gateway?: SmsGatewayId) => {
    setTest(null);
    start(async () => {
      const r = await sendTestSms(testPhone, gateway);
      if (!r.ok) setTest({ ok: false, text: r.errors.join(' ') });
      else if (!r.data.ok) setTest({ ok: false, text: r.data.error ?? 'Not sent.' });
      else setTest({ ok: true, text: `Test SMS sent to ${testPhone}.` });
      router.refresh();
    });
  };

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12, gap: 12 }}>
        <p className="small muted" style={{ margin: 0 }}>
          Connect the SMS company you buy SMS from. The <b>active</b> one sends order SMS and
          campaigns.
        </p>
        {readOnly ? null : (
          <input
            className="inp"
            style={{ maxWidth: 170 }}
            inputMode="tel"
            placeholder="Test number 01XXXXXXXXX"
            aria-label="Test phone number"
            value={testPhone}
            onChange={(e) => setTestPhone(e.target.value)}
          />
        )}
        <span className="small muted">
          Balance{' '}
          <b style={{ color: 'var(--ink)' }}>{data.balance === null ? '—' : tk(data.balance)}</b>
          {' · '}
          {data.sentToday} sent today
          {data.failedToday ? (
            <span style={{ color: 'var(--bad)' }}> · {data.failedToday} failed</span>
          ) : null}
        </span>
      </div>
      {error ? (
        <div
          className="cust-hint"
          role="alert"
          style={{ background: 'var(--bad-soft)', color: 'var(--bad)', marginBottom: 12 }}
        >
          <Icon name="alert" />
          <span>{error}</span>
        </div>
      ) : null}
      <div className="gw-grid">
        <div className={`card mk-card gw ${active ? 'act' : ''}`}>
          <div className="ic-h">
            <span className="ic-logo" style={{ '--lc': '#0E7C66' } as React.CSSProperties}>
              B
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <b>BulkSMSBD</b>
              <div className="small muted">
                {active
                  ? 'Sending all SMS'
                  : bulkConnected
                    ? 'Connected · not active'
                    : 'Not connected'}
                {active && !enabled ? ' · order SMS off' : ''}
              </div>
            </div>
            <span
              className={`pill ${bulkConnected ? 't-confirmed' : 't-returned'}`}
              style={{ fontSize: 11 }}
            >
              <span className="dot"></span>
              {active ? 'Active' : bulkConnected ? 'Connected' : 'Not set'}
            </span>
          </div>
          <label className="fl">
            <span>
              API key{' '}
              {view.apiKeyHint ? <span className="pill t-confirmed">{view.apiKeyHint}</span> : null}
            </span>
            <input
              className="inp mono"
              type="password"
              autoComplete="off"
              maxLength={SMS_LIMITS.apiKey}
              disabled={readOnly || pending}
              placeholder={
                view.apiKeySet ? 'Leave empty to keep the saved key' : 'e.g. paste api key'
              }
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
            />
          </label>
          <label className="fl">
            Sender ID
            <input
              className="inp mono"
              maxLength={SMS_LIMITS.senderId}
              disabled={readOnly || pending}
              placeholder="e.g. 8809612345678"
              value={senderId}
              onChange={(e) => setSenderId(e.target.value)}
            />
          </label>
          <label className="tg-row">
            <div>
              <b>Send order SMS automatically</b>
              <div className="small muted">The messages switched on below</div>
            </div>
            <span className="tg">
              <input
                type="checkbox"
                checked={enabled}
                disabled={readOnly || pending}
                onChange={(e) => setEnabled(e.target.checked)}
              />
              <span></span>
            </span>
          </label>
          {readOnly ? null : (
            <div className="row" style={{ gap: 6 }}>
              {active ? (
                <span className="small" style={{ color: 'var(--ok)', fontWeight: 600 }}>
                  ✓ Active gateway
                </span>
              ) : (
                <button
                  type="button"
                  className="btn sm"
                  disabled={pending || !bulkConnected}
                  onClick={() => makeActive('bulksmsbd')}
                >
                  Make active
                </button>
              )}
              <button
                type="button"
                className="btn sm"
                disabled={pending || !view.apiKeySet || !testPhone}
                title={view.apiKeySet ? 'Type a test number at the top' : 'Save the key first'}
                onClick={() => sendTest('bulksmsbd')}
              >
                <Icon name="msg" />
                Test SMS
              </button>
              <span style={{ flex: 1 }}></span>
              {view.apiKeySet ? (
                <button type="button" className="btn sm ghost" disabled={pending} onClick={remove}>
                  {sure ? 'Click again to remove' : 'Remove key'}
                </button>
              ) : null}
            </div>
          )}
          {test ? (
            <div
              className="cust-hint"
              role="status"
              style={
                test.ok
                  ? { background: 'var(--ok-soft)', color: 'var(--ok)' }
                  : { background: 'var(--bad-soft)', color: 'var(--bad)' }
              }
            >
              <Icon name={test.ok ? 'check' : 'alert'} />
              <span>{test.text}</span>
            </div>
          ) : null}
          <p className="small muted" style={{ margin: 0 }}>
            From your bulksmsbd.net dashboard. If IP whitelisting is on there, add this
            server&apos;s IP or turn it off.
          </p>
        </div>
        {(Object.keys(SMS_GATEWAYS) as Exclude<SmsGatewayId, 'bulksmsbd'>[]).map((id) => (
          <GatewayCard
            key={id}
            id={id}
            view={view}
            readOnly={readOnly}
            busy={pending}
            canTest={!!testPhone}
            onSaved={(v) => {
              setView(v);
              toast(`${SMS_GATEWAYS[id].name} saved`);
              router.refresh();
            }}
            onError={setError}
            onActivate={() => makeActive(id)}
            onTest={() => sendTest(id)}
          />
        ))}
      </div>

      <div className="card mk-card" style={{ marginTop: 16 }}>
        <h3>Order messages</h3>
        <p className="small muted">
          Sent to the customer&apos;s phone. You can use {SMS_PLACEHOLDERS.join(' ')}. Bangla fits
          70 characters per SMS instead of 160. “Order placed” goes out for storefront and landing
          page orders; the others when the status changes. Booking a courier sends “shipped” with
          the tracking code.
        </p>
        <div className="tg-list">
          {SMS_EVENTS.map((e) => {
            const p = smsParts(templates[e].text);
            return (
              <div key={e} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label className="tg-row">
                  <div>
                    <b>{SMS_EVENT_LABELS[e]}</b>
                    <div className="small muted num">
                      {p.length} chars · {p.parts} SMS{p.unicode ? ' (Bangla)' : ''}
                    </div>
                  </div>
                  <span className="tg">
                    <input
                      type="checkbox"
                      checked={templates[e].on}
                      disabled={readOnly || pending}
                      onChange={(ev) => setTemplate(e, { on: ev.target.checked })}
                    />
                    <span></span>
                  </span>
                </label>
                <textarea
                  className="inp"
                  rows={2}
                  maxLength={SMS_LIMITS.text}
                  disabled={readOnly || pending}
                  aria-label={`${SMS_EVENT_LABELS[e]} message`}
                  value={templates[e].text}
                  onChange={(ev) => setTemplate(e, { text: ev.target.value })}
                />
              </div>
            );
          })}
        </div>
        {readOnly ? null : (
          <button
            type="button"
            className="btn primary"
            style={{ alignSelf: 'flex-start' }}
            disabled={pending}
            onClick={save}
          >
            <Icon name="check" />
            {pending ? 'Saving…' : 'Save SMS settings'}
          </button>
        )}
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="m-head">
          <div className="grow">
            <h3 style={{ fontSize: 17 }}>Latest messages</h3>
            <div className="small muted">Every SMS the store tried to send</div>
          </div>
        </div>
        <div className="tbl-wrap">
          <table className="simple" style={{ minWidth: 760 }}>
            <thead>
              <tr>
                <th>When</th>
                <th>To</th>
                <th>Type</th>
                <th>Message</th>
                <th>Result</th>
              </tr>
            </thead>
            <tbody>
              {data.recent.map((r) => (
                <tr key={r.id}>
                  <td className="small" style={{ whiteSpace: 'nowrap' }}>
                    {ago(r.createdAt)}
                  </td>
                  <td className="mono small" style={{ whiteSpace: 'nowrap' }}>
                    {r.phone}
                    {r.orderNumber ? (
                      <div>
                        <Link href={`/admin/orders/${r.orderNumber}`}>#{r.orderNumber}</Link>
                      </div>
                    ) : null}
                  </td>
                  <td className="small" style={{ whiteSpace: 'nowrap' }}>
                    {KIND[r.kind] ?? r.kind}
                    {r.sentByName ? <div className="muted">{r.sentByName}</div> : null}
                  </td>
                  <td className="small">{r.body}</td>
                  <td className="small">
                    {r.ok ? (
                      <span style={{ color: 'var(--ok)', fontWeight: 600 }}>Sent</span>
                    ) : (
                      <span style={{ color: 'var(--bad)' }}>{r.error ?? 'Failed'}</span>
                    )}
                  </td>
                </tr>
              ))}
              {!data.recent.length ? (
                <tr>
                  <td colSpan={5}>
                    <div className="empty">No SMS sent yet.</div>
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

/** One SMS company (demo mkSmsGw card): its fields, Save, Make active and Test SMS. */
function GatewayCard({
  id,
  view,
  readOnly,
  busy,
  canTest,
  onSaved,
  onError,
  onActivate,
  onTest,
}: {
  id: Exclude<SmsGatewayId, 'bulksmsbd'>;
  view: SmsOverview['settings'];
  readOnly: boolean;
  busy: boolean;
  canTest: boolean;
  onSaved: (v: SmsOverview['settings']) => void;
  onError: (e: string | null) => void;
  onActivate: () => void;
  onTest: () => void;
}) {
  const g = SMS_GATEWAYS[id];
  const saved = view.gateways[id];
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(g.fields.map((f) => [f.key, f.secret ? '' : (saved.values[f.key] ?? '')])),
  );
  const [pending, start] = useTransition();
  const active = view.provider === id && saved.complete;
  const save = () =>
    start(async () => {
      onError(null);
      const r = await saveSmsGateway(id, values);
      if (!r.ok) return onError(r.errors.join(' '));
      setValues((v) =>
        Object.fromEntries(g.fields.map((f) => [f.key, f.secret ? '' : (v[f.key] ?? '')])),
      );
      onSaved(r.data);
    });
  return (
    <div className={`card mk-card gw ${active ? 'act' : ''}`}>
      <div className="ic-h">
        <span className="ic-logo" style={{ '--lc': g.color } as React.CSSProperties}>
          {g.name[0]}
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <b>{g.name}</b>
          <div className="small muted">
            {active
              ? 'Sending all SMS'
              : saved.complete
                ? 'Connected · not active'
                : 'Not connected'}
          </div>
        </div>
        <span
          className={`pill ${saved.complete ? 't-confirmed' : 't-returned'}`}
          style={{ fontSize: 11 }}
        >
          <span className="dot"></span>
          {active ? 'Active' : saved.complete ? 'Connected' : 'Not set'}
        </span>
      </div>
      {g.fields.map((f) => (
        <label className="fl" key={f.key}>
          <span>
            {f.label}
            {f.optional ? <small className="muted"> optional</small> : null}{' '}
            {f.secret && saved.hints[f.key] ? (
              <span className="pill t-confirmed">{saved.hints[f.key]}</span>
            ) : null}
          </span>
          <input
            className="inp mono"
            type={f.secret ? 'password' : 'text'}
            autoComplete="off"
            maxLength={300}
            disabled={readOnly || busy || pending}
            placeholder={
              f.secret && saved.hints[f.key]
                ? 'Leave empty to keep the saved one'
                : (f.placeholder ?? `e.g. paste ${f.label.toLowerCase()}`)
            }
            value={values[f.key] ?? ''}
            onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
          />
        </label>
      ))}
      {g.note ? (
        <p className="small muted" style={{ margin: 0 }}>
          {g.note}
        </p>
      ) : null}
      {readOnly ? null : (
        <div className="row" style={{ gap: 6 }}>
          <button type="button" className="btn sm" disabled={busy || pending} onClick={save}>
            <Icon name="check" />
            {pending ? 'Saving…' : 'Save'}
          </button>
          {active ? (
            <span className="small" style={{ color: 'var(--ok)', fontWeight: 600 }}>
              ✓ Active gateway
            </span>
          ) : (
            <button
              type="button"
              className="btn sm"
              disabled={busy || pending || !saved.complete}
              onClick={onActivate}
            >
              Make active
            </button>
          )}
          <span style={{ flex: 1 }}></span>
          <button
            type="button"
            className="btn sm"
            disabled={busy || pending || !saved.complete || !canTest}
            title={saved.complete ? 'Type a test number at the top' : 'Save every field first'}
            onClick={onTest}
          >
            <Icon name="msg" />
            Test SMS
          </button>
        </div>
      )}
    </div>
  );
}
