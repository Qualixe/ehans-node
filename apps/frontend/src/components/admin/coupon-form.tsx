'use client';

import { type AdminCoupon, COUPON_KIND_LABELS, COUPON_KINDS, type CouponKind } from '@ehans/shared';
import Link from 'next/link';
import { useActionState, useState } from 'react';
import type { CouponFormState } from '@/app/admin/(panel)/coupons/actions';
import { FormErrors } from './feedback';
import { submitKeepingValues } from '@/lib/admin/submit-keeping-values';

/** ISO → "YYYY-MM-DDTHH:mm" in Dhaka time, for <input type="datetime-local">. */
function dhakaLocal(iso: string | null): string {
  if (!iso) return '';
  // Dhaka is UTC+6 all year (no daylight saving)
  return new Date(new Date(iso).getTime() + 6 * 3600_000).toISOString().slice(0, 16);
}

/** Marketing → Coupons: create and edit (same layout as the other admin forms). */
export function CouponForm({
  coupon,
  action,
  readOnly,
}: {
  coupon: AdminCoupon | null;
  action: (prev: CouponFormState, form: FormData) => Promise<CouponFormState>;
  readOnly: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [kind, setKind] = useState<CouponKind>(coupon?.kind ?? 'percent');
  const editing = coupon !== null;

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
              <h2 className="font-bold text-fg">Coupon</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="code" className="admin-label">
                    Code *
                  </label>
                  <input
                    id="code"
                    name="code"
                    defaultValue={coupon?.code}
                    required
                    minLength={3}
                    maxLength={30}
                    pattern="[A-Za-z0-9_\-]{3,30}"
                    title="Letters, numbers, - and _ (3 to 30 characters)"
                    className="admin-input font-mono uppercase"
                    placeholder="EID10"
                    autoComplete="off"
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    Customers type this at checkout. Not case-sensitive.
                  </p>
                </div>
                <div>
                  <label htmlFor="description" className="admin-label">
                    Internal note
                  </label>
                  <input
                    id="description"
                    name="description"
                    defaultValue={coupon?.description ?? ''}
                    maxLength={200}
                    className="admin-input"
                    placeholder="Eid campaign, Facebook ad"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="kind" className="admin-label">
                    Discount type
                  </label>
                  <select
                    id="kind"
                    name="kind"
                    value={kind}
                    onChange={(e) => setKind(e.target.value as CouponKind)}
                    className="admin-input"
                  >
                    {COUPON_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {COUPON_KIND_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
                {kind === 'free_shipping' ? null : (
                  <div>
                    <label htmlFor="value" className="admin-label">
                      {kind === 'percent' ? 'Percent off *' : 'Taka off *'}
                    </label>
                    <input
                      id="value"
                      name="value"
                      type="number"
                      required
                      min={1}
                      max={kind === 'percent' ? 100 : undefined}
                      step={1}
                      defaultValue={coupon && coupon.kind !== 'free_shipping' ? coupon.value : ''}
                      className="admin-input"
                      placeholder={kind === 'percent' ? '10' : '200'}
                    />
                  </div>
                )}
                {kind === 'percent' ? (
                  <div>
                    <label htmlFor="maxDiscount" className="admin-label">
                      Maximum discount (৳)
                    </label>
                    <input
                      id="maxDiscount"
                      name="maxDiscount"
                      type="number"
                      min={1}
                      step={1}
                      defaultValue={coupon?.maxDiscount ?? ''}
                      className="admin-input"
                      placeholder="No cap"
                    />
                  </div>
                ) : null}
              </div>
              <p className="text-xs text-slate-500">
                {kind === 'free_shipping'
                  ? 'The delivery charge becomes free. Product prices stay the same.'
                  : 'Taken off the products total after any Bundle & Save discount. Delivery is charged as usual.'}
              </p>
            </section>

            <section className="admin-card space-y-4 p-6">
              <h2 className="font-bold text-fg">Conditions</h2>
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="minSubtotal" className="admin-label">
                    Minimum order (৳)
                  </label>
                  <input
                    id="minSubtotal"
                    name="minSubtotal"
                    type="number"
                    min={0}
                    step={1}
                    defaultValue={coupon?.minSubtotal || ''}
                    className="admin-input"
                    placeholder="Any amount"
                  />
                </div>
                <div>
                  <label htmlFor="usageLimit" className="admin-label">
                    Total uses
                  </label>
                  <input
                    id="usageLimit"
                    name="usageLimit"
                    type="number"
                    min={1}
                    step={1}
                    defaultValue={coupon?.usageLimit ?? ''}
                    className="admin-input"
                    placeholder="Unlimited"
                  />
                </div>
                <div>
                  <label htmlFor="perCustomerLimit" className="admin-label">
                    Uses per customer
                  </label>
                  <input
                    id="perCustomerLimit"
                    name="perCustomerLimit"
                    type="number"
                    min={1}
                    step={1}
                    defaultValue={coupon?.perCustomerLimit ?? ''}
                    className="admin-input"
                    placeholder="Unlimited"
                  />
                </div>
              </div>
              <p className="text-xs text-slate-500">
                Customers are counted by phone number. Cancelled, returned and fake orders give
                their use back.
              </p>
            </section>
          </div>

          <div className="space-y-6 xl:col-span-4">
            <section className="admin-card space-y-4 p-6">
              <h2 className="font-bold text-fg">Active dates</h2>
              <div>
                <label htmlFor="startsAt" className="admin-label">
                  Starts
                </label>
                <input
                  id="startsAt"
                  name="startsAt"
                  type="datetime-local"
                  defaultValue={dhakaLocal(coupon?.startsAt ?? null)}
                  className="admin-input"
                />
              </div>
              <div>
                <label htmlFor="endsAt" className="admin-label">
                  Ends
                </label>
                <input
                  id="endsAt"
                  name="endsAt"
                  type="datetime-local"
                  defaultValue={dhakaLocal(coupon?.endsAt ?? null)}
                  className="admin-input"
                />
              </div>
              <p className="text-xs text-slate-500">Bangladesh time. Leave empty for no limit.</p>
              <label className="flex items-center justify-between gap-3 text-sm text-slate-200">
                Coupon is on
                <input
                  type="checkbox"
                  name="isActive"
                  value="1"
                  defaultChecked={coupon?.isActive ?? true}
                  className="size-5 accent-blue-600"
                />
              </label>
            </section>

            {coupon ? (
              <section className="admin-card space-y-2 p-6 text-sm">
                <h2 className="font-bold text-fg">Usage</h2>
                <p className="text-slate-300">
                  Used on <strong className="text-fg">{coupon.used}</strong> open{' '}
                  {coupon.used === 1 ? 'order' : 'orders'}
                  {coupon.usageLimit ? ` of ${coupon.usageLimit}` : ''}.
                </p>
                <p className="text-slate-300">
                  Discount given:{' '}
                  <strong className="text-fg">
                    ৳{coupon.discountGiven.toLocaleString('en-US')}
                  </strong>
                </p>
              </section>
            ) : null}

            <div className="flex gap-3">
              {readOnly ? null : (
                <button
                  type="submit"
                  className="admin-btn-primary flex-1 py-2.5"
                  aria-busy={pending}
                >
                  {pending ? 'Saving…' : editing ? 'Save coupon' : 'Create coupon'}
                </button>
              )}
              <Link href="/admin/coupons" className="admin-btn-secondary">
                {readOnly ? 'Back' : 'Cancel'}
              </Link>
            </div>
          </div>
        </fieldset>
      </form>
    </>
  );
}
