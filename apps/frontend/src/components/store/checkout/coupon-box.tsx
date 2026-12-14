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

  if (look === 'qc') {
    return (
      <QxCoupon
        id={id}
        value={value}
        setValue={setValue}
        open={open}
        setOpen={setOpen}
        applied={applied}
        error={error}
        checking={checking}
        onApply={onApply}
        onRemove={onRemove}
      />
    );
  }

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
  const fieldClass = `buy-now-popup-field${error ? ' invalid' : ''}`;

  return (
    <div className={`${fieldClass} coupon-box`}>
      <label htmlFor={id}>Coupon code</label>
      <div className="coupon-box-row">
        <div className="coupon-box-input">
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
        <p className="buy-now-popup-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

const TAG = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z" />
    <circle cx="7.5" cy="7.5" r="1.5" />
  </svg>
);
const CROSS = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.4"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
);

/** The checkout page / Buy now popup coupon (`.qx` form): tag icon, × to clear and close. */
function QxCoupon({
  id,
  value,
  setValue,
  open,
  setOpen,
  applied,
  error,
  checking,
  onApply,
  onRemove,
}: {
  id: string;
  value: string;
  setValue: (v: string) => void;
  open: boolean;
  setOpen: (v: boolean) => void;
  applied: AppliedCoupon | null;
  error: string | null;
  checking: boolean;
  onApply: (code: string) => void;
  onRemove: () => void;
}) {
  const close = () => {
    setValue('');
    setOpen(false);
    onRemove(); // a code that didn't apply leaves the quote too
  };

  if (applied) {
    return (
      <div className="qcp qcp-on" aria-live="polite">
        <span className="qcp-ic">{TAG}</span>
        <p>
          <b>{applied.code}</b>
          <small>{applied.label}</small>
        </p>
        <button type="button" className="qcp-x" aria-label="কুপন বাদ দিন" onClick={close}>
          {CROSS}
        </button>
      </div>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        className="qcp-toggle"
        onClick={() => {
          setOpen(true);
          window.setTimeout(() => document.getElementById(id)?.focus(), 0);
        }}
      >
        <span className="qcp-ic">{TAG}</span>
        কুপন কোড আছে?
      </button>
    );
  }

  const apply = () => {
    const next = value.trim().toUpperCase();
    if (next) onApply(next);
  };

  return (
    <div className="qcp">
      <div className={error ? 'qcp-row bad' : 'qcp-row'}>
        <span className="qcp-ic">{TAG}</span>
        <input
          id={id}
          name="coupon"
          type="text"
          aria-label="কুপন কোড"
          placeholder="কুপন কোড লিখুন"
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
        <button type="button" className="qcp-x" aria-label="বন্ধ করুন" onClick={close}>
          {CROSS}
        </button>
        <button
          type="button"
          className="qcp-apply"
          onClick={apply}
          disabled={checking || !value.trim()}
          aria-busy={checking}
        >
          {checking ? '…' : 'Apply'}
        </button>
      </div>
      {error ? (
        <p className="qcp-err" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
