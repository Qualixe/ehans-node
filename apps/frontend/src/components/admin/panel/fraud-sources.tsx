import type { BdCourierKeyView, FraudSource, SecuritySettings } from '@ehans/shared';
import Link from 'next/link';
import { Icon } from '../demo-icon';
import { FraudKeyCard } from '../fraud-key-card';
import { SourceCard } from './fraud-source-card';
import { FraudSwitch } from './fraud-switch';

export type FraudTab = 'check' | 'sources';

/** Fraud checker tabs (client's final demo frTab). */
export function FraudTabs({
  on,
  main,
  switchOn,
  canSwitch = false,
}: {
  on: FraudTab;
  main: string;
  /** the on/off switch (null = this admin can't see the fraud settings) */
  switchOn: boolean | null;
  canSwitch?: boolean;
}) {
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
      <span className="row" style={{ gap: 18 }}>
        {switchOn !== null ? <FraudSwitch on={switchOn} canManage={canSwitch} /> : null}
        <span className="small muted">
          Main source: <b style={{ color: 'var(--ink)' }}>{main}</b>
        </span>
      </span>
    </div>
  );
}

/** Couriers whose own merchant API gives a customer's delivery record. */
const COURIER_SOURCES: {
  id: 'steadfast' | 'pathao';
  name: string;
  color: string;
  sub: string;
  note: string;
}[] = [
  {
    id: 'steadfast',
    name: 'Steadfast',
    color: '#0E7C66',
    sub: 'Its merchant API · Steadfast parcels only',
    note: 'Uses the Steadfast keys from the Couriers page. Steadfast limits how many numbers you can look up; checked numbers are saved and reused.',
  },
  {
    id: 'pathao',
    name: 'Pathao',
    color: '#E2552C',
    sub: 'Its merchant API · Pathao parcels only',
    note: 'Uses the Pathao keys from the Couriers page. Pathao has no public documentation for this; if your account only gets a rating, the check says so.',
  },
];

/** Still no way to connect (no API). */
const LATER: [string, string, string][] = [
  ['RedX account', '#C2342F', 'Your RedX merchant login'],
  ['Other fraud API', '#5E6470', 'Any checker with an API link and key'],
];

/**
 * Fraud checker → Integrations (demo fraudSources): BD Courier (all couriers), or Steadfast /
 * Pathao through their own merchant APIs. The main source answers every fraud check.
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
  const ready = (id: FraudSource) => keyView?.sources.find((s) => s.id === id)?.ready ?? false;
  const main = keyView?.source ?? 'bdcourier';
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
        <SourceCard
          id="bdcourier"
          name="BD Courier"
          color="#E5484D"
          sub="Paid API · all couriers in one check"
          ready={ready('bdcourier')}
          main={main === 'bdcourier'}
          canSwitch={!!keyView && canManageSettings}
        >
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
        </SourceCard>
        {COURIER_SOURCES.map((c) => (
          <SourceCard
            key={c.id}
            id={c.id}
            name={c.name}
            color={c.color}
            sub={c.sub}
            ready={ready(c.id)}
            main={main === c.id}
            canSwitch={!!keyView && canManageSettings}
          >
            <p className="small muted" style={{ margin: 0 }}>
              {ready(c.id) ? c.note : `Connect ${c.name} on the Couriers page to use it here.`}
            </p>
            {ready(c.id) ? null : (
              <Link className="small" href="/admin/shipments">
                Open Couriers
              </Link>
            )}
          </SourceCard>
        ))}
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
              No public fraud-check API to connect to. BD Courier already covers this courier’s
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
