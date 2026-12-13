'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { setFraudOn } from '@/app/admin/(panel)/settings/fraud/actions';

/**
 * The fraud checker's on/off switch (Fraud checker page and Settings → Fraud checker). Off: no courier history lookups on the
 * orders list, the order page, this page, the automatic check or the risky-customer advance.
 * Saved results stay.
 */
export function FraudSwitch({ on, canManage }: { on: boolean; canManage: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState(on);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="row" style={{ gap: 8 }}>
      <label
        className="tg"
        title={
          value
            ? 'On: numbers are checked with the main source'
            : 'Off: no numbers are looked up anywhere'
        }
      >
        <input
          type="checkbox"
          checked={value}
          disabled={!canManage || pending}
          aria-label="Fraud checker on or off"
          onChange={(e) => {
            const next = e.target.checked;
            setValue(next);
            setError(null);
            start(async () => {
              const r = await setFraudOn(next);
              if (!r.ok) {
                setValue(!next);
                setError(r.errors.join(' '));
                return;
              }
              router.refresh();
            });
          }}
        />
        <span></span>
        <b style={{ color: value ? 'var(--ok)' : 'var(--muted)' }}>
          {value ? 'Fraud checker on' : 'Fraud checker off'}
        </b>
      </label>
      {error ? (
        <span className="small" style={{ color: 'var(--bad)' }}>
          {error}
        </span>
      ) : null}
    </span>
  );
}
