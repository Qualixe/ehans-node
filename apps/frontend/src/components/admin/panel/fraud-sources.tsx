import type { BdCourierKeyView, SecuritySettings } from '@ehans/shared';
import Link from 'next/link';
import { Icon } from '../demo-icon';
import { FraudKeyCard } from '../fraud-key-card';

export type FraudTab = 'check' | 'sources';

/** Fraud checker tabs (client's final demo frTab). */
export function FraudTabs({ on, main }: { on: FraudTab; main: string }) {
  const tabs: [FraudTab, string, 'shield' | 'gear', string][] = [
    ['check', 'Check customer', 'shield', '/admin/fraud-checker'],
    ['sources', 'Integrations', 'gear', '/admin/fraud-checker?tab=sources'],
  ];
  return (
    <div className="row" style={{ justifyContent: 'space-between', marginBottom: 14, gap: 12 }}>
      <div className="tabs" style={{ width: 'max-content', margin: 0 }}>
        {tabs.map(([k, l, icon, href]) => (
          <Link key={k} href={href} className={on === k ? 'on' : undefined}>
            <Icon name={icon} />
            {l}
          </Link>
        ))}
      </div>
      <span className="small muted">
        Main source: <b style={{ color: 'var(--ink)' }}>{main}</b>
      </span>
    </div>
  );
}

const LATER: [string, string, string][] = [
  ['Steadfast account', '#0E7C66', 'Your Steadfast merchant login'],
  ['Pathao account', '#E2552C', 'Your Pathao merchant login'],
  ['RedX account', '#C2342F', 'Your RedX merchant login'],
  ['Other fraud API', '#5E6470', 'Any checker with an API link and key'],
];

/**
 * Fraud checker → Integrations (demo fraudSources). BD Courier is the real source; the courier
 * logins in the demo have no public fraud API, so they are shown as not available instead of
 * taking passwords that would never be used.
 */
export function FraudSources({
  keyView,
  security,
  canSettings,
  canManageSettings,
}: {
  keyView: BdCourierKeyView | null;
  security: SecuritySettings | null;
  canSettings: boolean;
  canManageSettings: boolean;
}) {
  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12, gap: 12 }}>
        <p className="small muted" style={{ margin: 0 }}>
          Where the courier history comes from. Every check, the order page and the automatic check
          at checkout use the main source.
        </p>
        {security ? (
          <Link className="small" href="/admin/security">
            Follow up below <b>{security.autoHoldBelow || 'off'}</b>
            {security.autoHoldBelow ? '% success' : ''} · change in Fraud &amp; security
          </Link>
        ) : null}
      </div>
      <div className="gw-grid">
        <div className={`card mk-card gw ${keyView?.complete ? 'act' : ''}`}>
          <div className="ic-h">
            <span className="ic-logo" style={{ '--lc': '#E5484D' } as React.CSSProperties}>
              B
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <b>BD Courier</b>
              <div className="small muted">Paid API · all couriers in one check</div>
            </div>
            <span
              className={`pill ${keyView?.complete ? 't-confirmed' : 't-returned'}`}
              style={{ fontSize: 11 }}
            >
              <span className="dot"></span>
              {keyView ? (keyView.complete ? 'Main source' : 'Not set') : 'Settings only'}
            </span>
          </div>
          {canSettings && keyView ? null : (
            <p className="small muted" style={{ margin: 0 }}>
              The API key is set under Settings, which you can’t open.
            </p>
          )}
          <div className="row" style={{ gap: 8 }}>
            <span style={{ flex: 1 }}></span>
            <a className="small" href="https://bdcourier.com" target="_blank" rel="noopener">
              Buy API
            </a>
          </div>
        </div>
        {LATER.map(([name, col, sub]) => (
          <div key={name} className="card mk-card gw" style={{ opacity: 0.7 }}>
            <div className="ic-h">
              <span className="ic-logo" style={{ '--lc': col } as React.CSSProperties}>
                {name[0]}
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <b>{name}</b>
                <div className="small muted">{sub}</div>
              </div>
              <span className="pill t-returned" style={{ fontSize: 11 }}>
                <span className="dot"></span>Not available yet
              </span>
            </div>
            <p className="small muted" style={{ margin: 0 }}>
              No public fraud-check API to connect to yet. BD Courier already covers this courier’s
              history.
            </p>
          </div>
        ))}
      </div>
      {canSettings && keyView ? (
        <div style={{ marginTop: 16 }}>
          <FraudKeyCard initial={keyView} readOnly={!canManageSettings} />
        </div>
      ) : null}
    </>
  );
}
