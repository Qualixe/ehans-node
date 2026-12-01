'use client';

import {
  BKASH_MODES,
  type BkashMode,
  type NagadSettingsView,
  type SslcommerzSettingsView,
} from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { type ReactNode, useState, useTransition } from 'react';
import {
  removeNagadKeys,
  removeSslKeys,
  saveNagadSettings,
  saveSslSettings,
  testNagad,
  testSsl,
} from '@/app/admin/(panel)/settings/payments/actions';
import { FormErrors } from './feedback';

type Result<T> = { ok: true; data: T } | { ok: false; errors: string[] };

function SavedHint({ hint }: { hint: string | null }) {
  return hint ? (
    <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-400 ring-1 ring-emerald-500/30">
      Saved {hint}
    </span>
  ) : null;
}

/** The parts every gateway card shares: title, on/off badge, mode, enable box, buttons. */
function GatewayCard<V extends { enabled: boolean; mode: BkashMode; complete: boolean }>({
  title,
  intro,
  view,
  readOnly,
  enabled,
  setEnabled,
  mode,
  setMode,
  offerLabel,
  onSave,
  onRemove,
  onTest,
  removeConfirm,
  children,
}: {
  title: string;
  intro: string;
  view: V;
  readOnly: boolean;
  enabled: boolean;
  setEnabled: (v: boolean) => void;
  mode: BkashMode;
  setMode: (m: BkashMode) => void;
  offerLabel: string;
  onSave: () => Promise<Result<V>>;
  onRemove: () => Promise<Result<V>>;
  onTest: () => Promise<Result<{ message: string }>>;
  removeConfirm: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [current, setCurrent] = useState(view);
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState<string | null>(null);
  const [test, setTest] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const run = (fn: () => Promise<Result<V>>, done: (v: V) => string) => {
    setErrors([]);
    setSaved(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) return setErrors(r.errors);
      setCurrent(r.data);
      setEnabled(r.data.enabled);
      setSaved(done(r.data));
      router.refresh();
    });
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
            current.enabled
              ? 'bg-emerald-500/10 text-emerald-400 ring-emerald-500/30'
              : 'bg-ink-700 text-slate-400 ring-ink-600'
          }`}
        >
          {current.enabled ? `On · ${current.mode === 'live' ? 'live' : 'sandbox'}` : 'Off'}
        </span>
      </div>
      <fieldset disabled={readOnly || pending} className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${title}-mode`} className="admin-label">
            Mode
          </label>
          <select
            id={`${title}-mode`}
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
        {children}
        <label className="flex items-center gap-3 self-end pb-2.5">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="size-4 accent-blue-600"
          />
          <span className="text-sm text-slate-200">{offerLabel}</span>
        </label>
      </fieldset>
      {mode === 'live' && enabled ? (
        <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-300 ring-1 ring-amber-500/30">
          Live mode takes real money from customers. Test the whole flow in sandbox first.
        </p>
      ) : null}
      {!readOnly ? (
        <div className="flex flex-wrap items-center gap-3 border-t border-ink-600 pt-5">
          <button
            type="button"
            className="admin-btn-primary"
            disabled={pending}
            onClick={() =>
              run(onSave, (v) =>
                v.enabled ? `Saved. Customers can now pay with ${title}.` : 'Saved.',
              )
            }
          >
            {pending ? 'Saving…' : 'Save'}
          </button>
          <button
            type="button"
            className="admin-btn-secondary"
            disabled={pending || !current.complete}
            title={current.complete ? undefined : 'Save every field first'}
            onClick={() => {
              setTest(null);
              start(async () => {
                const r = await onTest();
                setTest(
                  r.ok
                    ? { ok: true, text: r.data.message }
                    : { ok: false, text: r.errors.join(' ') },
                );
              });
            }}
          >
            Test connection
          </button>
          {current.complete ? (
            <button
              type="button"
              className="admin-link text-sm"
              disabled={pending}
              onClick={() => {
                if (confirm(removeConfirm)) run(onRemove, () => `${title} credentials removed.`);
              }}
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
  );
}

/** Settings → Payments: Nagad merchant ID, number and RSA keys. */
export function NagadSettingsForm({
  initial,
  readOnly,
}: {
  initial: NagadSettingsView;
  readOnly: boolean;
}) {
  const [enabled, setEnabled] = useState(initial.enabled);
  const [mode, setMode] = useState<BkashMode>(initial.mode);
  const [merchantId, setMerchantId] = useState(initial.merchantId);
  const [merchantNumber, setMerchantNumber] = useState(initial.merchantNumber);
  const [privateKey, setPrivateKey] = useState('');
  const [publicKey, setPublicKey] = useState('');
  const [view, setView] = useState(initial);

  return (
    <GatewayCard
      title="Nagad"
      intro="Nagad merchant checkout: the merchant ID and number, your private key and Nagad's public key (Nagad sends them when your merchant account is approved)."
      view={view}
      readOnly={readOnly}
      enabled={enabled}
      setEnabled={setEnabled}
      mode={mode}
      setMode={setMode}
      offerLabel="Offer “Pay with Nagad” at checkout"
      removeConfirm="Remove the saved Nagad keys? Nagad payment will be switched off."
      onSave={async () => {
        const r = await saveNagadSettings({
          enabled,
          mode,
          merchantId,
          merchantNumber,
          privateKey,
          publicKey,
        });
        if (r.ok) {
          setView(r.data);
          setPrivateKey('');
          setPublicKey('');
        }
        return r;
      }}
      onRemove={async () => {
        const r = await removeNagadKeys();
        if (r.ok) setView(r.data);
        return r;
      }}
      onTest={testNagad}
    >
      <div>
        <label htmlFor="nagad-merchant" className="admin-label">
          Merchant ID
        </label>
        <input
          id="nagad-merchant"
          autoComplete="off"
          maxLength={40}
          value={merchantId}
          onChange={(e) => setMerchantId(e.target.value)}
          className="admin-input font-mono"
        />
      </div>
      <div>
        <label htmlFor="nagad-number" className="admin-label">
          Merchant number
        </label>
        <input
          id="nagad-number"
          autoComplete="off"
          inputMode="numeric"
          maxLength={20}
          value={merchantNumber}
          onChange={(e) => setMerchantNumber(e.target.value)}
          className="admin-input font-mono"
          placeholder="01XXXXXXXXX"
        />
      </div>
      {(
        [
          ['nagad-private', 'Your private key', view.privateKeyHint, privateKey, setPrivateKey],
          ['nagad-public', "Nagad's public key", view.publicKeyHint, publicKey, setPublicKey],
        ] as const
      ).map(([id, label, hint, value, set]) => (
        <div key={id} className="sm:col-span-2">
          <label htmlFor={id} className="admin-label flex items-center gap-2">
            {label} <SavedHint hint={hint} />
          </label>
          <textarea
            id={id}
            rows={3}
            autoComplete="off"
            spellCheck={false}
            maxLength={5000}
            value={value}
            onChange={(e) => set(e.target.value)}
            className="admin-input font-mono text-xs"
            placeholder={
              hint
                ? 'Leave empty to keep the saved key'
                : 'Paste the key (with or without the BEGIN/END lines)'
            }
          />
        </div>
      ))}
    </GatewayCard>
  );
}

/** Settings → Payments: SSLCommerz store ID and password. */
export function SslSettingsForm({
  initial,
  readOnly,
}: {
  initial: SslcommerzSettingsView;
  readOnly: boolean;
}) {
  const [enabled, setEnabled] = useState(initial.enabled);
  const [mode, setMode] = useState<BkashMode>(initial.mode);
  const [storeId, setStoreId] = useState(initial.storeId);
  const [storePassword, setStorePassword] = useState('');
  const [view, setView] = useState(initial);

  return (
    <GatewayCard
      title="SSLCommerz"
      intro="Cards, mobile banking and internet banking on SSLCommerz's page. Use the store ID and store password from your SSLCommerz merchant panel (sandbox ones to test)."
      view={view}
      readOnly={readOnly}
      enabled={enabled}
      setEnabled={setEnabled}
      mode={mode}
      setMode={setMode}
      offerLabel="Offer “Card / mobile banking” at checkout"
      removeConfirm="Remove the saved SSLCommerz password? Card payment will be switched off."
      onSave={async () => {
        const r = await saveSslSettings({ enabled, mode, storeId, storePassword });
        if (r.ok) {
          setView(r.data);
          setStorePassword('');
        }
        return r;
      }}
      onRemove={async () => {
        const r = await removeSslKeys();
        if (r.ok) setView(r.data);
        return r;
      }}
      onTest={testSsl}
    >
      <div>
        <label htmlFor="ssl-store" className="admin-label">
          Store ID
        </label>
        <input
          id="ssl-store"
          autoComplete="off"
          maxLength={80}
          value={storeId}
          onChange={(e) => setStoreId(e.target.value)}
          className="admin-input font-mono"
        />
      </div>
      <div>
        <label htmlFor="ssl-pass" className="admin-label flex items-center gap-2">
          Store password <SavedHint hint={view.storePasswordHint} />
        </label>
        <input
          id="ssl-pass"
          type="password"
          autoComplete="off"
          maxLength={200}
          value={storePassword}
          onChange={(e) => setStorePassword(e.target.value)}
          className="admin-input font-mono"
          placeholder={view.storePasswordHint ? 'Leave empty to keep the saved value' : ''}
        />
      </div>
    </GatewayCard>
  );
}
