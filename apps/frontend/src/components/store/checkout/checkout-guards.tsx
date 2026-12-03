'use client';

import { useEffect, useState, useTransition } from 'react';
import { sendCheckoutOtp } from '@/lib/checkout-actions';
import { formatPrice } from '@/lib/format';

/**
 * Fraud & security "OTP check on checkout": "Send code" texts a 6-digit code to the phone typed
 * above; the shopper types it here and it goes with the order (the API checks it).
 */
export function OtpBox({
  phone,
  code,
  onCode,
  look,
}: {
  /** the valid, normalised phone, or null while it isn't one yet */
  phone: string | null;
  code: string;
  onCode: (code: string) => void;
  look: 'ck' | 'qc';
}) {
  const [pending, start] = useTransition();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  // the resend countdown
  useEffect(() => {
    if (wait <= 0) return;
    const t = window.setTimeout(() => setWait((w) => w - 1), 1000);
    return () => window.clearTimeout(t);
  }, [wait]);

  const send = () =>
    start(async () => {
      if (!phone) return;
      setMessage(null);
      const r = await sendCheckoutOtp(phone);
      if ('error' in r) return setMessage({ ok: false, text: r.error });
      setSentTo(phone);
      setWait(r.retryAfter);
      setMessage({ ok: true, text: `We texted a 6-digit code to ${phone}.` });
    });

  const changed = sentTo !== null && sentTo !== phone;
  const button = (
    <button
      type="button"
      className={look === 'ck' ? 'ck-btn ck-otp-btn' : 'qc-otp-btn'}
      disabled={pending || !phone || (wait > 0 && !changed)}
      onClick={send}
    >
      {pending
        ? 'Sending…'
        : wait > 0 && !changed
          ? `Resend in ${wait}s`
          : sentTo && !changed
            ? 'Resend code'
            : 'Send code'}
    </button>
  );
  const input = (
    <input
      id={`${look}-otp`}
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={6}
      placeholder="Code from SMS *"
      value={code}
      onChange={(e) => onCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
    />
  );
  const note = message ? (
    <p
      className={
        message.ok ? `${look}-otp-note` : look === 'ck' ? 'ck-error-text ck-show' : 'qc-error'
      }
    >
      {message.text}
    </p>
  ) : (
    <p className={`${look}-otp-note`}>
      {phone ? 'Confirm your number: tap Send code.' : 'Type your mobile number first.'}
    </p>
  );

  return look === 'ck' ? (
    <div className="ck-field ck-wide ck-otp">
      <label htmlFor="ck-otp" className="ck-sr">
        Code from SMS
      </label>
      <div className="ck-otp-row">
        {input}
        {button}
      </div>
      {note}
    </div>
  ) : (
    <div className="qc-field qc-otp">
      <label htmlFor="qc-otp" className="qc-visually-hidden">
        Code from SMS
      </label>
      <div className="qc-otp-row">
        <div className="qc-input">{input}</div>
        {button}
      </div>
      {note}
    </div>
  );
}

/** Fraud & security "Ask advance from risky customers": why this order must be paid online first. */
export function AdvanceNote({
  amount,
  total,
  look,
}: {
  amount: number;
  total: number;
  look: 'ck' | 'qc';
}) {
  return (
    <p className={look === 'ck' ? 'ck-pay-note ck-advance' : 'qc-advance'} role="note">
      To confirm this order, please pay <b>{formatPrice(amount)}</b> in advance online
      {amount < total ? `; the other ${formatPrice(total - amount)} is cash on delivery` : ''}.
    </p>
  );
}
