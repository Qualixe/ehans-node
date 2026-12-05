'use client';

import {
  MANUAL_ACCOUNT_KINDS,
  type ManualAccountKind,
  type ManualPaymentSettings,
  type ManualWallet,
} from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { saveManualPayments } from '@/app/admin/(panel)/settings/payments/actions';
import { FormErrors } from './feedback';

const WALLETS = [
  { key: 'bkash', label: 'bKash' },
  { key: 'nagad', label: 'Nagad' },
] as const;

/**
 * Settings → Payments → Send Money: the bKash / Nagad numbers the cart checkout shows. The
 * shopper sends the order total to the number and types the TrxID; staff check it in the app
 * and press "Money received" on the order page.
 */
export function ManualPaymentsForm({
  initial,
  readOnly,
}: {
  initial: ManualPaymentSettings;
  readOnly: boolean;
}) {
  const router = useRouter();
  const [value, setValue] = useState(initial);
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();

  const set = (key: 'bkash' | 'nagad', patch: Partial<ManualWallet>) => {
    setSaved(false);
    setValue((v) => ({ ...v, [key]: { ...v[key], ...patch } }));
  };

  const save = () => {
    setErrors([]);
    setSaved(false);
    start(async () => {
      const r = await saveManualPayments(value);
      if (!r.ok) return setErrors(r.errors);
      setValue(r.data);
      setSaved(true);
      router.refresh();
    });
  };

  return (
    <section className="admin-card space-y-5 p-6">
      <FormErrors errors={errors} />
      <div>
        <h2 className="font-bold text-fg">Send Money (bKash / Nagad number)</h2>
        <p className="text-sm text-slate-400">
          Shown on the checkout page next to cash on delivery. The customer sends the order total to
          this number from their own app and types the transaction ID (TrxID). Check the TrxID in
          your app, then press <b>Money received</b> on the order page.
        </p>
      </div>
      <fieldset disabled={readOnly || pending} className="grid gap-4 sm:grid-cols-2">
        {WALLETS.map(({ key, label }) => (
          <div key={key} className="space-y-3 rounded-xl border border-ink-600 p-4">
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={value[key].enabled}
                onChange={(e) => set(key, { enabled: e.target.checked })}
                className="size-4 accent-blue-600"
              />
              <span className="text-sm font-semibold text-slate-200">Offer {label}</span>
            </label>
            <div>
              <label htmlFor={`manual-${key}-number`} className="admin-label">
                {label} number
              </label>
              <input
                id={`manual-${key}-number`}
                className="admin-input"
                inputMode="numeric"
                maxLength={14}
                placeholder="01XXXXXXXXX"
                value={value[key].number}
                onChange={(e) => set(key, { number: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor={`manual-${key}-kind`} className="admin-label">
                Account type
              </label>
              <select
                id={`manual-${key}-kind`}
                className="admin-input"
                value={value[key].kind}
                onChange={(e) => set(key, { kind: e.target.value as ManualAccountKind })}
              >
                {(Object.keys(MANUAL_ACCOUNT_KINDS) as ManualAccountKind[]).map((k) => (
                  <option key={k} value={k}>
                    {MANUAL_ACCOUNT_KINDS[k].label} (customer uses “{MANUAL_ACCOUNT_KINDS[k].action}
                    ”)
                  </option>
                ))}
              </select>
            </div>
          </div>
        ))}
      </fieldset>
      {!readOnly ? (
        <div className="flex flex-wrap items-center gap-3 border-t border-ink-600 pt-5">
          <button type="button" className="admin-btn-primary" disabled={pending} onClick={save}>
            {pending ? 'Saving…' : 'Save'}
          </button>
          {saved ? <span className="text-sm text-emerald-400">Saved.</span> : null}
        </div>
      ) : null}
    </section>
  );
}
