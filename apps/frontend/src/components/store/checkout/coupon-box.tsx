'use client';

import type { AppliedCoupon } from '@ehans/shared';
import { useState } from 'react';

/**
 * "Have a coupon?" field for the cart checkout and the Buy now popup. The API decides whether
 * the code applies (the parent re-quotes with it); this only collects the code and shows the
 * result. `look` picks the field classes of the form it sits in.
 */
export function CouponBox({
  look,
  code,
  applied,
  error,
  checking,
  onApply,
  onRemove,
  defaultOpen = false,
}: {
  look: 'checkout' | 'qc';
  /** The code being quoted, or null. */
  code: string | null;
  applied: AppliedCoupon | null;
  error: string | null;
  checking: boolean;
  onApply: (code: string) => void;
  onRemove: () => void;
  /** Show the code field straight away (the checkout's own card already says "coupon"). */
  defaultOpen?: boolean;
}) {
  const [value, setValue] = useState(code ?? '');
  const [open, setOpen] = useState(defaultOpen || Boolean(code));
  const id = `${look}-coupon`;

  if (applied) {
    return (
      <div className="coupon-box coupon-box-applied" aria-live="polite">
        <p>
          <strong>{applied.code}</strong> applied · {applied.label}
        </p>
        <button
          type="button"
          className="coupon-box-remove"
          onClick={() => {
            setValue('');
            onRemove();
          }}
        >
          Remove
        </button>
      </div>
    );
  }

  if (!open) {
    return (
      <button type="button" className="coupon-box-toggle" onClick={() => setOpen(true)}>
        Have a coupon code?
      </button>
    );
  }

  const apply = () => {
    const next = value.trim().toUpperCase();
    if (next) onApply(next);
  };
  const fieldClass =
    look === 'qc'
      ? `qc-field${error ? ' has-error' : ''}`
      : `buy-now-popup-field${error ? ' invalid' : ''}`;

  return (
    <div className={`${fieldClass} coupon-box`}>
      <label htmlFor={id} className={look === 'qc' ? 'qc-visually-hidden' : undefined}>
        Coupon code
      </label>
      <div className="coupon-box-row">
        <div className={look === 'qc' ? 'qc-input coupon-box-input' : 'coupon-box-input'}>
          <input
            id={id}
            name="coupon"
            type="text"
            placeholder="Coupon code"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={30}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              // Enter applies the code instead of placing the order
              if (e.key === 'Enter') {
                e.preventDefault();
                apply();
              }
            }}
            aria-invalid={error ? true : undefined}
          />
        </div>
        <button
          type="button"
          className="coupon-box-apply"
          onClick={apply}
          disabled={checking || !value.trim()}
          aria-busy={checking}
        >
          {checking ? 'Checking…' : 'Apply'}
        </button>
      </div>
      {error ? (
        <p className={look === 'qc' ? 'qc-error' : 'buy-now-popup-error'} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
