'use client';

import type { PushSettingsView } from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import {
  removePushSettings,
  savePushSettings,
  sendTestPush,
} from '@/app/admin/(panel)/settings/push/actions';
import { FormErrors } from './feedback';

const EVENTS = [
  ['New order', 'every storefront order, with the total, area and items (orders access)'],
  ['Send Money to check', 'bKash / Nagad Send Money orders with the TrxID (orders access)'],
  ['Inbox', 'Messenger, Instagram, WhatsApp and contact form messages (orders access)'],
  [
    'Reviews and comments',
    'new product reviews (products access) and blog comments (content access) to approve',
  ],
] as const;

/** Settings → Push notifications: paste the Firebase service account key, test, remove. */
export function PushSettingsCard({
  initial,
  readOnly,
}: {
  initial: PushSettingsView;
  readOnly: boolean;
}) {
  const router = useRouter();
  const [view, setView] = useState(initial);
  const [key, setKey] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const reset = () => {
    setErrors([]);
    setNote(null);
  };

  const save = () => {
    reset();
    start(async () => {
      const r = await savePushSettings(key.trim());
      if (!r.ok) return setErrors(r.errors);
      setView(r.data);
      setKey('');
      setNote('Saved. Sign in on the app, then send a test notification.');
      router.refresh();
    });
  };

  const remove = () => {
    if (!window.confirm('Remove the Firebase key? Phones stop getting notifications.')) return;
    reset();
    start(async () => {
      const r = await removePushSettings();
      if (!r.ok) return setErrors(r.errors);
      setView(r.data);
      setNote('Removed. No notifications are sent.');
      router.refresh();
    });
  };

  const test = () => {
    reset();
    start(async () => {
      const r = await sendTestPush();
      if (!r.ok) return setErrors(r.errors);
      const { devices, sent, error } = r.data;
      if (error) return setErrors([error]);
      if (devices === 0)
        return setErrors([
          'None of your phones is registered yet. Sign in on the Ehans Admin app and allow notifications.',
        ]);
      setNote(`Sent to ${sent} of ${devices} phone${devices === 1 ? '' : 's'}.`);
    });
  };

  const status = view.configured
    ? { text: 'On', cls: 'bg-emerald-500/10 text-emerald-400 ring-emerald-500/30' }
    : { text: 'Not set up', cls: 'bg-ink-700 text-slate-400 ring-ink-600' };

  return (
    <div className="space-y-6">
      <FormErrors errors={errors} />
      {note ? (
        <p className="rounded-lg bg-emerald-500/10 px-4 py-3 text-sm text-emerald-400 ring-1 ring-emerald-500/30">
          {note}
        </p>
      ) : null}

      <section className="admin-card space-y-5 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-bold text-fg">Firebase (Cloud Messaging)</h2>
            <p className="text-sm text-slate-400">
              In the Firebase console open Project settings → Service accounts → &quot;Generate new
              private key&quot;, then paste the whole JSON file here. The private key is stored on
              the server and never shown again.
            </p>
          </div>
          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${status.cls}`}>
            {status.text}
          </span>
        </div>

        {view.configured ? (
          <dl className="grid max-w-xl gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-slate-400">Project</dt>
              <dd className="font-mono text-fg">{view.projectId}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-slate-400">Service account</dt>
              <dd className="break-all font-mono text-fg">{view.clientEmail}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Phones registered</dt>
              <dd className="font-semibold text-fg">{view.devices}</dd>
            </div>
          </dl>
        ) : null}

        <fieldset disabled={readOnly || pending} className="space-y-4">
          <div>
            <label htmlFor="push-key" className="admin-label">
              {view.configured ? 'Replace the key' : 'Service account key (JSON)'}
            </label>
            <textarea
              id="push-key"
              rows={8}
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder='{ "type": "service_account", "project_id": "…", "private_key": "…", "client_email": "…" }'
              spellCheck={false}
              autoComplete="off"
              className="admin-input max-w-xl font-mono text-xs"
            />
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className="admin-btn-primary"
              disabled={key.trim().length < 100}
              onClick={save}
            >
              {pending ? 'Working…' : 'Save'}
            </button>
            {view.configured ? (
              <>
                <button type="button" className="admin-btn-secondary" onClick={test}>
                  Send test to my phones
                </button>
                <button type="button" className="admin-btn-secondary text-red-400" onClick={remove}>
                  Remove
                </button>
              </>
            ) : null}
          </div>
        </fieldset>
      </section>

      <section className="admin-card space-y-3 p-6">
        <h2 className="font-bold text-fg">What the phones get</h2>
        <p className="text-sm text-slate-400">
          Each staff member gets only what their permissions let them open; paused accounts get
          nothing. Signing out on the app stops its notifications.
        </p>
        <ul className="space-y-2 text-sm">
          {EVENTS.map(([title, text]) => (
            <li key={title}>
              <span className="font-semibold text-fg">{title}</span>
              <span className="text-slate-400">: {text}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
