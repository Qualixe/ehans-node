'use client';

import { BUMP_NOTE_MAX, DEFAULT_BUMP_NOTE, type StoreSettings } from '@ehans/shared';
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

            <section className="admin-card space-y-4 p-6">
              <div>
                <h2 className="font-bold text-fg">Order bump</h2>
                <p className="text-xs text-slate-400">
                  The recommended product at checkout (each product&apos;s Checkout offer sets the
                  product and its discount).
                </p>
              </div>
              <Field
                id="bumpNote"
                label="Text under the offer"
                maxLength={BUMP_NOTE_MAX}
                placeholder={DEFAULT_BUMP_NOTE}
                defaultValue={settings.bumpNote ?? ''}
                hint="Shown on the checkout page, the Buy now popup and landing pages for every product that has no text of its own (product form → Checkout offer → Text under the offer). Empty = the text shown here in grey."
              />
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
              <div>
                <h2 className="font-bold text-fg">Buy it now</h2>
                <p className="text-xs text-slate-400">
                  The button under Add to cart on product pages.
                </p>
              </div>
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  name="buyNowButton"
                  defaultChecked={settings.buyNowButton}
                  className="mt-1 size-4 accent-blue-600"
                />
                <span className="text-sm">
                  <strong className="block text-fg">Show the Buy it now button</strong>
                  <span className="text-slate-400">Off: product pages show Add to cart only.</span>
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  name="quickBuy"
                  defaultChecked={settings.quickBuy}
                  className="mt-1 size-4 accent-blue-600"
                />
                <span className="text-sm">
                  <strong className="block text-fg">Quick checkout popup</strong>
                  <span className="text-slate-400">
                    On: Buy it now opens the one-step order popup. Off: it adds the product to the
                    cart and opens the checkout page. Landing pages always use the popup.
                  </span>
                </span>
              </label>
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
