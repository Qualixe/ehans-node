'use client';

import {
  SMS_EVENT_LABELS,
  SMS_EVENTS,
  SMS_LIMITS,
  SMS_PLACEHOLDERS,
  type SmsEvent,
  type SmsSettingsView,
  type SmsTemplate,
} from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import {
  removeSmsKey,
  saveSmsSettings,
  sendTestSms,
} from '@/app/admin/(panel)/settings/sms/actions';
import { FormErrors } from './feedback';
import { SmsCounter } from './sms-box';

/** Settings → SMS: BulkSMSBD key, sender ID, order messages and a test send. */
export function SmsSettingsForm({
  initial,
  readOnly,
}: {
  initial: SmsSettingsView;
  readOnly: boolean;
}) {
  const router = useRouter();
  const [view, setView] = useState(initial);
  const [enabled, setEnabled] = useState(initial.enabled);
  const [apiKey, setApiKey] = useState('');
  const [senderId, setSenderId] = useState(initial.senderId);
  const [templates, setTemplates] = useState(initial.templates);
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState<string | null>(null);
  const [testPhone, setTestPhone] = useState('');
  const [test, setTest] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const setTemplate = (e: SmsEvent, patch: Partial<SmsTemplate>) =>
    setTemplates((t) => ({ ...t, [e]: { ...t[e], ...patch } }));

  const save = () => {
    setErrors([]);
    setSaved(null);
    start(async () => {
      const r = await saveSmsSettings({ enabled, apiKey, senderId, templates });
      if (!r.ok) return setErrors(r.errors);
      setView(r.data);
      setApiKey('');
      setSaved('Saved.');
      router.refresh();
    });
  };

  const remove = () => {
    if (!confirm('Remove the saved API key? Order SMS will stop until a new key is added.')) return;
    setErrors([]);
    start(async () => {
      const r = await removeSmsKey();
      if (!r.ok) return setErrors(r.errors);
      setView(r.data);
      setEnabled(false);
      setSaved('API key removed.');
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
    <div className="space-y-6">
      <FormErrors errors={errors} />
      <section className="admin-card space-y-5 p-6">
        <div>
          <h2 className="font-bold text-fg">BulkSMSBD account</h2>
          <p className="text-sm text-slate-400">
            From your bulksmsbd.net dashboard: the API key and an approved sender ID. If IP
            whitelisting is on there, add this server&rsquo;s IP or turn it off.
          </p>
        </div>
        <fieldset disabled={readOnly || pending} className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="apiKey" className="admin-label flex items-center gap-2">
              API key
              {view.apiKeySet ? (
                <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-400 ring-1 ring-emerald-500/30">
                  Saved {view.apiKeyHint}
                </span>
              ) : null}
            </label>
            <input
              id="apiKey"
              type="password"
              autoComplete="off"
              maxLength={SMS_LIMITS.apiKey}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              className="admin-input font-mono"
              placeholder={
                view.apiKeySet ? 'Leave empty to keep the saved key' : 'Paste your API key'
              }
            />
            {view.apiKeySet && !readOnly ? (
              <button type="button" className="admin-link mt-1.5 text-xs" onClick={remove}>
                Remove saved key
              </button>
            ) : null}
          </div>
          <div>
            <label htmlFor="senderId" className="admin-label">
              Sender ID
            </label>
            <input
              id="senderId"
              maxLength={SMS_LIMITS.senderId}
              value={senderId}
              onChange={(e) => setSenderId(e.target.value)}
              className="admin-input font-mono"
              placeholder="e.g. 8809617600000"
            />
          </div>
          <label className="flex items-center gap-3 sm:col-span-2">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="size-4 accent-blue-600"
            />
            <span className="text-sm text-slate-200">
              Send order SMS automatically (the messages switched on below)
            </span>
          </label>
        </fieldset>
      </section>

      <section className="admin-card space-y-4 p-6">
        <div>
          <h2 className="font-bold text-fg">Order messages</h2>
          <p className="text-sm text-slate-400">
            Sent to the customer&rsquo;s phone. You can use{' '}
            {SMS_PLACEHOLDERS.map((p, i) => (
              <span key={p}>
                {i ? ' ' : ''}
                <code className="rounded bg-ink-700 px-1 text-xs">{p}</code>
              </span>
            ))}
            . Bangla text is fine but fits 70 characters per SMS instead of 160.
          </p>
        </div>
        <fieldset disabled={readOnly || pending} className="space-y-4">
          {SMS_EVENTS.map((e) => (
            <div key={e} className="space-y-2 rounded-xl p-4 ring-1 ring-ink-600">
              <label className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={templates[e].on}
                  onChange={(ev) => setTemplate(e, { on: ev.target.checked })}
                  className="size-4 accent-blue-600"
                />
                <span className="font-semibold text-slate-200">{SMS_EVENT_LABELS[e]}</span>
              </label>
              <textarea
                rows={2}
                maxLength={SMS_LIMITS.text}
                value={templates[e].text}
                aria-label={`${SMS_EVENT_LABELS[e]} message`}
                onChange={(ev) => setTemplate(e, { text: ev.target.value })}
                className="admin-input"
              />
              <SmsCounter text={templates[e].text} />
            </div>
          ))}
        </fieldset>
        <p className="text-xs text-slate-500">
          “Order placed” goes out for storefront and landing-page orders; the others when staff (or
          a courier sync) change the status. Booking a courier sends “shipped” with the tracking
          code.
        </p>
      </section>

      {readOnly ? null : (
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="admin-btn-primary py-2.5"
            onClick={save}
            disabled={pending}
            aria-busy={pending}
          >
            {pending ? 'Saving…' : 'Save SMS settings'}
          </button>
          {saved ? <span className="text-sm text-emerald-400">{saved}</span> : null}
        </div>
      )}

      {readOnly ? null : (
        <section className="admin-card space-y-3 p-6">
          <h2 className="font-bold text-fg">Send a test SMS</h2>
          <p className="text-sm text-slate-400">Uses the saved key and sender ID (save first).</p>
          <div className="flex flex-wrap items-center gap-3">
            <input
              value={testPhone}
              onChange={(e) => setTestPhone(e.target.value)}
              className="admin-input max-w-56"
              placeholder="01XXXXXXXXX"
              aria-label="Test phone number"
              inputMode="tel"
            />
            <button
              type="button"
              className="admin-btn-secondary"
              onClick={sendTest}
              disabled={pending || !view.apiKeySet}
            >
              Send test
            </button>
          </div>
          {test ? (
            <p className={`text-sm ${test.ok ? 'text-emerald-400' : 'text-red-400'}`} role="status">
              {test.text}
            </p>
          ) : null}
        </section>
      )}
    </div>
  );
}
