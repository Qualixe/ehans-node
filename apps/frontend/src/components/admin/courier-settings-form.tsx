'use client';

import type { CourierName, CourierSettingsView } from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { type ReactNode, useState, useTransition } from 'react';
import {
  removeCourierKeys,
  savePathao,
  saveSteadfast,
  testCourier,
} from '@/app/admin/(panel)/settings/couriers/actions';
import { FormErrors } from './feedback';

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

/** One courier's card: badge, fields, Save / Test / Remove. */
function CourierCard({
  courier,
  title,
  intro,
  complete,
  fromEnv,
  readOnly,
  onSave,
  onSaved,
  children,
}: {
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
    </div>
  );
}
