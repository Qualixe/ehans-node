'use client';

import {
  advanceFor,
  type OnlineMethod,
  PAYMENT_PLANS,
  type PaymentPlan,
  type PublicPaymentOptions,
} from '@ehans/shared';
import { useState } from 'react';
import { formatPrice } from '@/lib/format';

/** Online gateways as shoppers see them, in this order. */
export const GATEWAYS: { key: OnlineMethod; label: string; short: string }[] = [
  { key: 'bkash', label: 'Pay with bKash', short: 'bKash' },
  { key: 'nagad', label: 'Pay with Nagad', short: 'Nagad' },
  { key: 'sslcommerz', label: 'Card / mobile banking', short: 'Card / bank' },
];

/** Gateways switched on in Settings → Payments. */
export const availableGateways = (options: PublicPaymentOptions) =>
  GATEWAYS.filter((g) => options[g.key]);

/** The gateway's own logo file in public/assets/payments (added by the shop owner). */
const LOGO: Record<OnlineMethod, string> = {
  bkash: '/assets/payments/bkash.png',
  // the square emblem (nagad.png is the wide logo with the name)
  nagad: '/assets/payments/nagad-icon.png',
  sslcommerz: '/assets/payments/sslcommerz.png',
};

/**
 * How bKash and Nagad look on a payment choice: bKash = its icon + "bKash"; Nagad = only its
 * wide logo (the name is part of it). Other gateways: their icon + their name.
 */
export function PayBrand({ brand, name }: { brand: string; name: string }) {
  if (brand === 'nagad') {
    return (
      <span className="pm-brand">
        <img className="pm-wide" src="/assets/payments/nagad.png" alt="Nagad" />
      </span>
    );
  }
  return (
    <span className="pm-brand">
      <span className="pm-ic">
        {brand === 'bkash' ? (
          <img src={LOGO.bkash} alt="" />
        ) : (
          <GatewayIcon method={brand as OnlineMethod} />
        )}
      </span>
      <b>{brand === 'bkash' ? 'bKash' : name}</b>
    </span>
  );
}

/** bKash / Nagad logo for the Send Money choice (same files as the gateways). */
export function WalletLogo({ wallet, alt = '' }: { wallet: 'bkash' | 'nagad'; alt?: string }) {
  return <img className="wallet-logo" src={LOGO[wallet]} alt={alt} />;
}

/**
 * Small icon for a gateway: its logo file when the shop has added one, else our own plain
 * drawing (an "N" for Nagad, a card for SSLCommerz).
 */
export function GatewayIcon({ method }: { method: OnlineMethod }) {
  const [missing, setMissing] = useState(false);
  if (!missing || method === 'bkash') {
    return <img src={LOGO[method]} alt="" onError={() => setMissing(true)} />;
  }
  if (method === 'nagad') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect width="24" height="24" rx="5" fill="#f47c20" />
        <path d="M7 17V7h1.6l5.6 7.2V7H16v10h-1.6L8.8 9.8V17z" fill="#fff" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="1.5" y="4.5" width="21" height="15" rx="2.5" fill="#2f6db0" />
      <rect x="1.5" y="8" width="21" height="2.6" fill="#1d4f86" />
      <rect x="4.5" y="13.5" width="6" height="2" rx="1" fill="#fff" />
    </svg>
  );
}

/** "Choose payment plan": 50 / 75 % now (the rest on delivery) or all of it. */
export function PlanPicker({
  plan,
  onChange,
  total,
  look,
}: {
  plan: PaymentPlan;
  onChange: (p: PaymentPlan) => void;
  total: number | null;
  look: 'ck' | 'qc';
}) {
  return (
    <fieldset className={look === 'ck' ? 'ck-plan' : 'ck-plan qc-plan'}>
      <legend className="ck-plan-title">Choose payment plan</legend>
      {PAYMENT_PLANS.map((p) => {
        const now = total === null ? null : advanceFor(total, p);
        return (
          <label key={p} className={`ck-plan-option${plan === p ? ' on' : ''}`}>
            <input
              type="radio"
              name={`payment_plan_${look}`}
              value={p}
              checked={plan === p}
              onChange={() => onChange(p)}
            />
            <span className="ck-plan-radio" aria-hidden="true"></span>
            <span className="ck-plan-text">
              {p === 100
                ? 'Full payment in advance'
                : `${p}% advance payment is required to confirm your order.`}
              {now !== null && total !== null ? (
                <small>
                  Pay {formatPrice(now)} now
                  {now < total ? ` · ${formatPrice(total - now)} on delivery` : ''}
                </small>
              ) : null}
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
