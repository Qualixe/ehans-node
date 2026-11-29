'use client';

import type { StoreSettings } from '@ehans/shared';
import { useActionState, useState } from 'react';
import type { SettingsFormState } from '@/app/admin/(panel)/settings/actions';
import { FormErrors } from './feedback';
import { submitKeepingValues } from '@/lib/admin/submit-keeping-values';

function Field({
  id,
  label,
  hint,
  ...input
}: {
  id: keyof StoreSettings;
  label: string;
  hint?: string;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={id} className="admin-label">
        {label}
      </label>
      <input id={id} name={id} className="admin-input" {...input} />
      {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

/** Settings → Store settings: contact details, online ordering, delivery charges. */
export function StoreSettingsForm({
  settings,
  action,
  readOnly,
}: {
  settings: StoreSettings;
  action: (prev: SettingsFormState, form: FormData) => Promise<SettingsFormState>;
  readOnly: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [status, setStatus] = useState(settings.status);

  return (
    <>
      <FormErrors errors={state.errors} />
      <form
        action={formAction}
        onSubmit={submitKeepingValues(formAction)}
        className="grid gap-6 xl:grid-cols-12"
      >
        <fieldset disabled={readOnly || pending} className="contents">
          <div className="space-y-6 xl:col-span-8">
            <section className="admin-card space-y-4 p-6">
              <div>
                <h2 className="font-bold text-fg">Store details</h2>
                <p className="mt-1 text-sm text-slate-400">
                  Shown in the footer, contact, FAQ and policy pages, on invoices and parcel slips.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  id="name"
                  label="Store name *"
                  defaultValue={settings.name}
                  required
                  maxLength={80}
                />
                <Field
                  id="email"
                  label="Email *"
                  type="email"
                  defaultValue={settings.email}
                  required
                  maxLength={254}
                />
                <Field
                  id="phone"
                  label="Phone *"
                  type="tel"
                  defaultValue={settings.phone}
                  required
                  maxLength={20}
                  hint="Customers call this number, e.g. +8801XXXXXXXXX."
                />
                <Field
                  id="whatsapp"
                  label="WhatsApp *"
                  inputMode="numeric"
                  defaultValue={settings.whatsapp}
                  required
                  maxLength={20}
                  hint="With country code, no +, e.g. 8801XXXXXXXXX."
                />
              </div>
              <Field
                id="address"
                label="Address *"
                defaultValue={settings.address}
                required
                maxLength={200}
                hint="Also used for the map on the contact page."
              />
            </section>

            <section className="admin-card space-y-4 p-6">
              <div>
                <h2 className="font-bold text-fg">Delivery charges</h2>
                <p className="mt-1 text-sm text-slate-400">
                  Charged at checkout by the customer&rsquo;s district, and the default in the order
                  forms. Free-delivery bundles and coupons still apply.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  id="deliveryInsideDhaka"
                  label="Inside Dhaka (৳) *"
                  type="number"
                  min={0}
                  max={5000}
                  step={1}
                  required
                  defaultValue={settings.deliveryInsideDhaka}
                />
                <Field
                  id="deliveryOutsideDhaka"
                  label="Outside Dhaka (৳) *"
                  type="number"
                  min={0}
                  max={5000}
                  step={1}
                  required
                  defaultValue={settings.deliveryOutsideDhaka}
                />
              </div>
            </section>
          </div>

          <div className="space-y-6 xl:col-span-4">
            <section className="admin-card space-y-4 p-6">
              <h2 className="font-bold text-fg">Online ordering</h2>
              {(['live', 'paused'] as const).map((value) => (
                <label
                  key={value}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl p-3 ring-1 ${status === value ? 'bg-blue-500/10 ring-blue-500/40' : 'ring-ink-600 hover:bg-ink-800'}`}
                >
                  <input
                    type="radio"
                    name="status"
                    value={value}
                    checked={status === value}
                    onChange={() => setStatus(value)}
                    className="mt-1 accent-blue-600"
                  />
                  <span className="text-sm">
                    <strong className="block text-fg">
                      {value === 'live' ? 'Taking orders' : 'Paused'}
                    </strong>
                    <span className="text-slate-400">
                      {value === 'live'
                        ? 'Customers can order from the website.'
                        : 'The website shows products but refuses new orders and asks customers to call.'}
                    </span>
                  </span>
                </label>
              ))}
            </section>

            <section className="admin-card space-y-4 p-6">
              <h2 className="font-bold text-fg">Dashboard</h2>
              <Field
                id="aovTarget"
                label="Average order value target (৳)"
                type="number"
                min={0}
                step={1}
                required
                defaultValue={settings.aovTarget}
              />
            </section>

            {readOnly ? null : (
              <button type="submit" className="admin-btn-primary w-full py-2.5" aria-busy={pending}>
                {pending ? 'Saving…' : 'Save settings'}
              </button>
            )}
          </div>
        </fieldset>
      </form>
    </>
  );
}
