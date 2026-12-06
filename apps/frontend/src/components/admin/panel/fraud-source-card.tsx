'use client';

import type { FraudSource } from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { type ReactNode, useState, useTransition } from 'react';
import { setFraudSource } from '@/app/admin/(panel)/settings/fraud/actions';
import { Icon } from '../demo-icon';

/** One fraud-check source (demo fraudSources card) with "Make main source". */
export function SourceCard({
  id,
  name,
  color,
  sub,
  ready,
  main,
  canSwitch,
  children,
}: {
  id: FraudSource;
  name: string;
  color: string;
  sub: string;
  ready: boolean;
  main: boolean;
  canSwitch: boolean;
  children?: ReactNode;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const use = () =>
    start(async () => {
      setError(null);
      const r = await setFraudSource(id);
      if (!r.ok) return setError(r.errors.join(' '));
      router.refresh();
    });
  return (
    <div className={`card mk-card gw ${main && ready ? 'act' : ''}`}>
      <div className="ic-h">
        <span className="ic-logo" style={{ '--lc': color } as React.CSSProperties}>
          {name[0]}
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <b>{name}</b>
          <div className="small muted">{sub}</div>
        </div>
        <span className={`pill ${ready ? 't-confirmed' : 't-returned'}`} style={{ fontSize: 11 }}>
          <span className="dot"></span>
          {main && ready ? 'Main source' : ready ? 'Connected' : 'Not connected'}
        </span>
      </div>
      {children}
      <div className="row" style={{ gap: 8 }}>
        {main ? (
          <span
            className="small"
            style={{ color: ready ? 'var(--ok)' : 'var(--bad)', fontWeight: 600 }}
          >
            <Icon name={ready ? 'check' : 'alert'} />{' '}
            {ready ? 'Main source' : 'Main source, not connected'}
          </span>
        ) : canSwitch ? (
          <button type="button" className="btn sm" disabled={pending || !ready} onClick={use}>
            Make main source
          </button>
        ) : null}
      </div>
      {error ? (
        <p className="small" style={{ margin: 0, color: 'var(--bad)' }} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
