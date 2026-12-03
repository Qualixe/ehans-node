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
} from '@ehans/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import {
  removeSmsKey,
  saveSmsSettings,
  sendTestSms,
} from '@/app/admin/(panel)/settings/sms/actions';
import { Icon } from '../demo-icon';
import { ago, tk, ToastProvider, useToast } from '../panel/panel-ui';

/** The demo's other SMS companies: none is connected yet, so they are shown as not available. */
const LATER: [string, string][] = [
  ['Alpha SMS (sms.net.bd)', '#2F6DB0'],
  ['SSL Wireless', '#1F4E9C'],
  ['Green Web SMS', '#3E8E2E'],
  ['MiM SMS', '#B0411E'],
  ['REVE SMS', '#6A55B5'],
  ['Twilio', '#E5484D'],
];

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
  const active = view.apiKeySet && !!view.senderId;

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

  const sendTest = () => {
    setTest(null);
    start(async () => {
      const r = await sendTestSms(testPhone);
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
                {active ? 'Sending all SMS' : 'Not connected'}
                {active && !enabled ? ' · order SMS off' : ''}
              </div>
            </div>
            <span
              className={`pill ${active ? 't-confirmed' : 't-returned'}`}
              style={{ fontSize: 11 }}
            >
              <span className="dot"></span>
              {active ? 'Active' : 'Not set'}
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
              <input
                className="inp"
                style={{ maxWidth: 150 }}
                inputMode="tel"
                placeholder="01XXXXXXXXX"
                aria-label="Test phone number"
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
              />
              <button
                type="button"
                className="btn sm"
                disabled={pending || !view.apiKeySet}
                title={view.apiKeySet ? 'Uses the saved key and sender ID' : 'Save the key first'}
                onClick={sendTest}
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
        {LATER.map(([name, col]) => (
          <div key={name} className="card mk-card gw" style={{ opacity: 0.7 }}>
            <div className="ic-h">
              <span className="ic-logo" style={{ '--lc': col } as React.CSSProperties}>
                {name[0]}
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <b>{name}</b>
                <div className="small muted">Not connected</div>
              </div>
              <span className="pill t-returned" style={{ fontSize: 11 }}>
                <span className="dot"></span>Not available yet
              </span>
            </div>
            <p className="small muted" style={{ margin: 0 }}>
              Sending through {name} isn&apos;t built yet. BulkSMSBD sends every SMS for now.
            </p>
          </div>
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
