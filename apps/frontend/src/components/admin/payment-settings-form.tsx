'use client';

import { BKASH_MODES, type BkashMode, type BkashSettingsView } from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import {
  removeBkashKeys,
  saveBkashSettings,
  testBkash,
} from '@/app/admin/(panel)/settings/payments/actions';
import { FormErrors } from './feedback';

function Secret({
  id,
  label,
  hint,
  value,
  onChange,
}: {
  id: string;
  label: string;
  hint: string | null;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label htmlFor={id} className="admin-label flex items-center gap-2">
        {label}
        {hint ? (
          <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-400 ring-1 ring-emerald-500/30">
            Saved {hint}
          </span>
        ) : null}
      </label>
      <input
        id={id}
        type="password"
        autoComplete="off"
        maxLength={300}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="admin-input font-mono"
        placeholder={hint ? 'Leave empty to keep the saved value' : 'Paste from bKash'}
      />
    </div>
  );
}

/** Settings → Payments: bKash merchant credentials, sandbox/live, on/off and a sign-in test. */
export function PaymentSettingsForm({
  initial,
  readOnly,
}: {
  initial: BkashSettingsView;
  readOnly: boolean;
}) {
  const router = useRouter();
  const [view, setView] = useState(initial);
  const [enabled, setEnabled] = useState(initial.enabled);
  const [mode, setMode] = useState<BkashMode>(initial.mode);
  const [username, setUsername] = useState(initial.username);
  const [password, setPassword] = useState('');
  const [appKey, setAppKey] = useState('');
  const [appSecret, setAppSecret] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState<string | null>(null);
  const [test, setTest] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const save = () => {
    setErrors([]);
    setSaved(null);
    start(async () => {
      const r = await saveBkashSettings({ enabled, mode, username, password, appKey, appSecret });
      if (!r.ok) return setErrors(r.errors);
      setView(r.data);
      setPassword('');
      setAppKey('');
      setAppSecret('');
      setSaved(r.data.enabled ? 'Saved. Customers can now pay with bKash.' : 'Saved.');
      router.refresh();
    });
  };

  const remove = () => {
    if (!confirm('Remove the saved bKash credentials? bKash payment will be switched off.')) return;
    setErrors([]);
    start(async () => {
      const r = await removeBkashKeys();
      if (!r.ok) return setErrors(r.errors);
      setView(r.data);
      setEnabled(false);
      setSaved('bKash credentials removed.');
      router.refresh();
    });
  };

  const runTest = () => {
    setTest(null);
    start(async () => {
      const r = await testBkash();
      setTest(r.ok ? { ok: true, text: r.data.message } : { ok: false, text: r.errors.join(' ') });
    });
  };

  return (
    <div className="space-y-6">
      <FormErrors errors={errors} />
      <section className="admin-card space-y-5 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-bold text-fg">bKash</h2>
            <p className="text-sm text-slate-400">
              bKash Tokenized Checkout merchant credentials (from bKash when your merchant account
              is approved). Use the sandbox credentials to test first.
            </p>
          </div>
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${
              view.enabled
                ? 'bg-emerald-500/10 text-emerald-400 ring-emerald-500/30'
                : 'bg-ink-700 text-slate-400 ring-ink-600'
            }`}
          >
            {view.enabled ? `On · ${view.mode === 'live' ? 'live' : 'sandbox'}` : 'Off'}
          </span>
        </div>
        <fieldset disabled={readOnly || pending} className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="mode" className="admin-label">
              Mode
            </label>
            <select
              id="mode"
              value={mode}
              onChange={(e) => setMode(e.target.value as BkashMode)}
              className="admin-input"
            >
              {(Object.keys(BKASH_MODES) as BkashMode[]).map((m) => (
                <option key={m} value={m}>
                  {BKASH_MODES[m]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="username" className="admin-label">
              Username
            </label>
            <input
              id="username"
              autoComplete="off"
              maxLength={120}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="admin-input font-mono"
              placeholder="bKash merchant username"
            />
          </div>
          <Secret
            id="password"
            label="Password"
            hint={view.passwordHint}
            value={password}
            onChange={setPassword}
          />
          <Secret
            id="appKey"
            label="App key"
            hint={view.appKeyHint}
            value={appKey}
            onChange={setAppKey}
          />
          <Secret
            id="appSecret"
            label="App secret"
            hint={view.appSecretHint}
            value={appSecret}
            onChange={setAppSecret}
          />
          <label className="flex items-center gap-3 self-end pb-2.5">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="size-4 accent-blue-600"
            />
            <span className="text-sm text-slate-200">
              Offer &ldquo;Pay with bKash&rdquo; at checkout
            </span>
          </label>
        </fieldset>
        {mode === 'live' && enabled ? (
          <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-300 ring-1 ring-amber-500/30">
            Live mode takes real money from customers. Test the whole flow in sandbox first.
          </p>
        ) : null}
        {!readOnly ? (
          <div className="flex flex-wrap items-center gap-3 border-t border-ink-600 pt-5">
            <button type="button" className="admin-btn-primary" disabled={pending} onClick={save}>
              {pending ? 'Saving…' : 'Save'}
            </button>
            <button
              type="button"
              className="admin-btn-secondary"
              disabled={pending || !view.complete}
              title={view.complete ? undefined : 'Save every credential first'}
              onClick={runTest}
            >
              Test connection
            </button>
            {view.complete ? (
              <button
                type="button"
                className="admin-link text-sm"
                disabled={pending}
                onClick={remove}
              >
                Remove credentials
              </button>
            ) : null}
            {saved ? <span className="text-sm text-emerald-400">{saved}</span> : null}
            {test ? (
              <span className={`text-sm ${test.ok ? 'text-emerald-400' : 'text-red-400'}`}>
                {test.text}
              </span>
            ) : null}
          </div>
        ) : null}
      </section>

      <section className="admin-card space-y-2 p-6 text-sm text-slate-400">
        <h2 className="font-bold text-fg">How it works</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            At checkout the customer picks <b className="text-slate-200">Pay with bKash</b> or cash
            on delivery. The order is saved and the stock kept while they pay on bKash&rsquo;s page.
          </li>
          <li>
            When bKash confirms the full amount, the order is marked paid (nothing to collect on
            delivery) and the &ldquo;order received&rdquo; SMS goes out.
          </li>
          <li>
            A cancelled or failed payment cancels the order and puts the stock back. Payments left
            unfinished for 30 minutes are checked with bKash and cancelled if unpaid.
          </li>
          <li>
            On the order page staff can <b className="text-slate-200">Check with bKash</b> or{' '}
            <b className="text-slate-200">Refund</b> a paid order.
          </li>
          <li>The test signs in to bKash only; no payment is made.</li>
        </ul>
      </section>
    </div>
  );
}
