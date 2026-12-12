'use client';

import type { CourierName, CourierSettingsView } from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { type ReactNode, useState, useTransition } from 'react';
import Link from 'next/link';
import {
  removeCourierKeys,
  savePathao,
  saveSteadfast,
  setCourierWebhook,
  testCourier,
} from '@/app/admin/(panel)/settings/couriers/actions';
import { getPublicEnv } from '@/lib/env';
import { FormErrors } from './feedback';
import { ago } from './panel/panel-ui';

type Result<T> = { ok: true; data: T } | { ok: false; errors: string[] };

function SavedHint({ hint }: { hint: string | null }) {
  return hint ? (
    <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-400 ring-1 ring-emerald-500/30">
      Saved {hint}
    </span>
  ) : null;
}

function Field({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint?: string | null;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="admin-label flex items-center gap-2">
        {label}
        {hint !== undefined ? <SavedHint hint={hint} /> : null}
      </label>
      {children}
    </div>
  );
}

/** Where to paste the webhook in each courier's merchant panel (same as Couriers → Setup). */
const WEBHOOK_HELP: Record<CourierName, string> = {
  steadfast:
    'Steadfast merchant panel → API → Webhook: paste the URL, and the secret as the Bearer token.',
  pathao:
    'Pathao merchant panel → Developers API → Webhook Integration: paste the URL and the secret.',
  carrybee: 'CarryBee merchant panel → API Integration → Webhook: paste the URL and the secret.',
};

/**
 * The courier's status webhook: the URL to paste in its merchant panel and the secret it must
 * send. Delivered / returned / partial then update the orders by themselves.
 */
function WebhookBox({
  courier,
  view,
  readOnly,
  onSaved,
}: {
  courier: CourierName;
  view: CourierSettingsView;
  readOnly: boolean;
  onSaved: (v: CourierSettingsView) => void;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const hook = view.webhooks[courier];
  const url = `${getPublicEnv().NEXT_PUBLIC_API_URL.replace(/\/+$/, '')}/webhooks/couriers/${courier}`;
  const copy = (text: string, what: string) =>
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(what);
      window.setTimeout(() => setCopied(null), 1500);
    });
  const set = (on: boolean) =>
    start(async () => {
      setError(null);
      const r = await setCourierWebhook(courier, on);
      if (!r.ok) return setError(r.errors.join(' '));
      onSaved(r.data);
    });
  return (
    <div className="space-y-3 border-t border-ink-600 pt-5">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-bold text-fg">Status webhook</h3>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ${
            hook.secret
              ? 'bg-emerald-500/10 text-emerald-400 ring-emerald-500/30'
              : 'bg-ink-700 text-slate-400 ring-ink-600'
          }`}
        >
          {hook.secret
            ? hook.lastAt
              ? `On · last update ${ago(hook.lastAt)}`
              : 'On · waiting for the first update'
            : 'Off'}
        </span>
      </div>
      <p className="text-sm text-slate-400">
        Delivered, returned and partial deliveries update the order by themselves.{' '}
        {WEBHOOK_HELP[courier]}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <span className="admin-label">Webhook URL</span>
          <div className="flex gap-2">
            <input
              className="admin-input font-mono"
              readOnly
              value={url}
              aria-label="Webhook URL"
            />
            <button type="button" className="admin-btn-secondary" onClick={() => copy(url, 'url')}>
              {copied === 'url' ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>
        <div>
          <span className="admin-label">Webhook secret</span>
          {hook.secret ? (
            <div className="flex gap-2">
              <input
                className="admin-input font-mono"
                readOnly
                value={hook.secret}
                aria-label="Webhook secret"
              />
              <button
                type="button"
                className="admin-btn-secondary"
                onClick={() => copy(hook.secret!, 'secret')}
              >
                {copied === 'secret' ? 'Copied' : 'Copy'}
              </button>
            </div>
          ) : (
            <p className="py-2 text-sm text-slate-400">No secret yet: the webhook is off.</p>
          )}
        </div>
      </div>
      {!readOnly ? (
        <div className="flex flex-wrap items-center gap-3">
          {hook.secret ? (
            <>
              <button
                type="button"
                className="admin-btn-secondary"
                disabled={pending}
                onClick={() => {
                  if (
                    confirm(
                      'Make a new secret? The old one stops working until you paste the new one.',
                    )
                  )
                    set(true);
                }}
              >
                New secret
              </button>
              <button
                type="button"
                className="admin-link text-sm"
                disabled={pending}
                onClick={() => set(false)}
              >
                Turn webhook off
              </button>
            </>
          ) : (
            <button
              type="button"
              className="admin-btn-secondary"
              disabled={pending}
              onClick={() => set(true)}
            >
              Turn on webhook
            </button>
          )}
          {error ? <span className="text-sm text-red-400">{error}</span> : null}
        </div>
      ) : null}
    </div>
  );
}

/** One courier's card: badge, fields, Save / Test / Remove, status webhook. */
function CourierCard({
  courier,
  title,
  intro,
  complete,
  fromEnv,
  readOnly,
  onSave,
  onSaved,
  view,
  children,
}: {
  view: CourierSettingsView;
  courier: CourierName;
  title: string;
  intro: string;
  complete: boolean;
  fromEnv: boolean;
  readOnly: boolean;
  onSave: () => Promise<Result<CourierSettingsView>>;
  onSaved: (v: CourierSettingsView) => void;
  children: ReactNode;
}) {
  const router = useRouter();
  const [errors, setErrors] = useState<string[]>([]);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const finish = (r: Result<CourierSettingsView>, text: string) => {
    if (!r.ok) return setErrors(r.errors);
    onSaved(r.data);
    setNote({ ok: true, text });
    router.refresh();
  };

  return (
    <section className="admin-card space-y-5 p-6">
      <FormErrors errors={errors} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-bold text-fg">{title}</h2>
          <p className="text-sm text-slate-400">{intro}</p>
        </div>
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${
            complete
              ? 'bg-emerald-500/10 text-emerald-400 ring-emerald-500/30'
              : 'bg-ink-700 text-slate-400 ring-ink-600'
          }`}
        >
          {complete ? 'Ready to book' : 'Not set up'}
        </span>
      </div>
      {fromEnv ? (
        <p className="rounded-lg bg-blue-500/10 px-3 py-2 text-xs text-slate-300 ring-1 ring-blue-500/20">
          The keys in use come from the server&apos;s settings file. Saving here replaces them.
        </p>
      ) : null}
      <fieldset disabled={readOnly || pending} className="grid gap-4 sm:grid-cols-2">
        {children}
      </fieldset>
      {!readOnly ? (
        <div className="flex flex-wrap items-center gap-3 border-t border-ink-600 pt-5">
          <button
            type="button"
            className="admin-btn-primary"
            disabled={pending}
            onClick={() => {
              setErrors([]);
              setNote(null);
              start(async () => finish(await onSave(), 'Saved.'));
            }}
          >
            {pending ? 'Saving…' : 'Save'}
          </button>
          <button
            type="button"
            className="admin-btn-secondary"
            disabled={pending || !complete}
            title={complete ? undefined : 'Save every field first'}
            onClick={() => {
              setNote(null);
              start(async () => {
                const r = await testCourier(courier);
                setNote(
                  r.ok
                    ? { ok: true, text: r.data.message }
                    : { ok: false, text: r.errors.join(' ') },
                );
              });
            }}
          >
            Test connection
          </button>
          {complete && !fromEnv ? (
            <button
              type="button"
              className="admin-link text-sm"
              disabled={pending}
              onClick={() => {
                if (!confirm(`Remove the saved ${title} keys? Booking with ${title} will stop.`))
                  return;
                setErrors([]);
                start(async () =>
                  finish(await removeCourierKeys(courier), `${title} keys removed.`),
                );
              }}
            >
              Remove keys
            </button>
          ) : null}
          {note ? (
            <span className={`text-sm ${note.ok ? 'text-emerald-400' : 'text-red-400'}`}>
              {note.text}
            </span>
          ) : null}
        </div>
      ) : null}
      <WebhookBox courier={courier} view={view} readOnly={readOnly} onSaved={onSaved} />
    </section>
  );
}

const secretProps = (hint: string | null) => ({
  type: 'password' as const,
  autoComplete: 'off',
  maxLength: 200,
  className: 'admin-input font-mono',
  placeholder: hint ? 'Leave empty to keep the saved value' : '',
});

/** Settings → Couriers: Steadfast and Pathao merchant API keys. */
export function CourierSettingsForm({
  initial,
  readOnly,
}: {
  initial: CourierSettingsView;
  readOnly: boolean;
}) {
  const [view, setView] = useState(initial);
  // Steadfast
  const [apiKey, setApiKey] = useState('');
  const [secretKey, setSecretKey] = useState('');
  // Pathao
  const [clientId, setClientId] = useState(initial.pathao.clientId);
  const [clientSecret, setClientSecret] = useState('');
  const [username, setUsername] = useState(initial.pathao.username);
  const [password, setPassword] = useState('');
  const [storeId, setStoreId] = useState(initial.pathao.storeId);
  const [sandbox, setSandbox] = useState(initial.pathao.sandbox);

  return (
    <div className="space-y-6">
      <CourierCard
        courier="steadfast"
        title="Steadfast"
        intro="API key and secret key from the Steadfast merchant panel (API section). Used to book parcels, including bulk booking."
        complete={view.steadfast.complete}
        fromEnv={view.steadfast.fromEnv}
        readOnly={readOnly}
        onSave={async () => {
          const r = await saveSteadfast({ apiKey, secretKey });
          if (r.ok) {
            setApiKey('');
            setSecretKey('');
          }
          return r;
        }}
        onSaved={setView}
        view={view}
      >
        <Field id="sf-api" label="API key" hint={view.steadfast.apiKeyHint}>
          <input
            id="sf-api"
            {...secretProps(view.steadfast.apiKeyHint)}
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
          />
        </Field>
        <Field id="sf-secret" label="Secret key" hint={view.steadfast.secretKeyHint}>
          <input
            id="sf-secret"
            {...secretProps(view.steadfast.secretKeyHint)}
            value={secretKey}
            onChange={(e) => setSecretKey(e.target.value)}
          />
        </Field>
      </CourierCard>

      <CourierCard
        courier="pathao"
        title="Pathao"
        intro="Merchant API credentials from the Pathao merchant panel (Developer API), your merchant login and the store ID parcels are sent from."
        complete={view.pathao.complete}
        fromEnv={view.pathao.fromEnv}
        readOnly={readOnly}
        onSave={async () => {
          const r = await savePathao({
            clientId,
            clientSecret,
            username,
            password,
            storeId,
            sandbox,
          });
          if (r.ok) {
            setClientSecret('');
            setPassword('');
          }
          return r;
        }}
        onSaved={setView}
        view={view}
      >
        <Field id="pa-client" label="Client ID">
          <input
            id="pa-client"
            autoComplete="off"
            maxLength={100}
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            className="admin-input font-mono"
          />
        </Field>
        <Field id="pa-secret" label="Client secret" hint={view.pathao.clientSecretHint}>
          <input
            id="pa-secret"
            {...secretProps(view.pathao.clientSecretHint)}
            value={clientSecret}
            onChange={(e) => setClientSecret(e.target.value)}
          />
        </Field>
        <Field id="pa-user" label="Merchant login email">
          <input
            id="pa-user"
            type="email"
            autoComplete="off"
            maxLength={150}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="admin-input"
          />
        </Field>
        <Field id="pa-pass" label="Merchant password" hint={view.pathao.passwordHint}>
          <input
            id="pa-pass"
            {...secretProps(view.pathao.passwordHint)}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        <Field id="pa-store" label="Store ID">
          <input
            id="pa-store"
            inputMode="numeric"
            autoComplete="off"
            maxLength={20}
            value={storeId}
            onChange={(e) => setStoreId(e.target.value)}
            className="admin-input font-mono"
            placeholder="e.g. 12345"
          />
        </Field>
        <label className="flex items-center gap-3 self-end pb-2.5">
          <input
            type="checkbox"
            checked={sandbox}
            onChange={(e) => setSandbox(e.target.checked)}
            className="size-4 accent-blue-600"
          />
          <span className="text-sm text-slate-200">Sandbox (test bookings, not real parcels)</span>
        </label>
      </CourierCard>
      <p className="text-sm text-slate-400">
        CarryBee, the default courier, auto-send and booking defaults are in{' '}
        <Link className="admin-link" href="/admin/shipments">
          Couriers → Setup
        </Link>
        .
      </p>
    </div>
  );
}
