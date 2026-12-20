import type { AccountTransaction, MoneyAccount } from '@ehans/shared';
import Link from 'next/link';
import { Icon } from '../demo-icon';
import { tk } from '../panel/fmt';

/**
 * Small pieces shared by the Accounts screens (client's Accounts.html demo): account colours and
 * logos, month navigation, date helpers. No hooks: usable from server and client components.
 */

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
export const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
export const monthLabel = (m: string) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
export const shiftMonth = (m: string, by: number) => {
  const d = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};
export const money = (n: number) => (n < 0 ? `−${tk(-n)}` : tk(n));
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const at = (d: string) => new Date(`${d}T12:00:00Z`);
export const dayShort = (d: string) =>
  at(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const dayLong = (d: string) =>
  at(d).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
export const dayWeek = (d: string) =>
  at(d).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

/** The demo's account colours: cash green, bank blue, bKash pink, Nagad orange. */
export function accountColour(a: Pick<MoneyAccount, 'kind' | 'name'>) {
  if (a.kind === 'cash') return '#0F8A57';
  if (a.kind === 'bank') return '#1C6FD1';
  if (/nagad/i.test(a.name)) return '#F26A21';
  if (/bkash|bikash/i.test(a.name)) return '#E2136E';
  return '#5E6470';
}

/** Round coloured icon (demo acIcon). */
export function AccIcon({ a }: { a: Pick<MoneyAccount, 'kind' | 'name'> }) {
  const icon = a.kind === 'cash' ? 'cash' : a.kind === 'bank' ? 'bank' : 'wallet';
  return (
    <i className="acc-ic" style={{ '--k': accountColour(a) } as React.CSSProperties}>
      <Icon name={icon} />
    </i>
  );
}

/** Brand logo for bKash / Nagad, drawn bank and cash pictures otherwise (demo acLogo). */
export function AccLogo({ a }: { a: Pick<MoneyAccount, 'kind' | 'name'> }) {
  if (a.kind === 'mobile' && /bkash|bikash/i.test(a.name))
    return (
      <span className="lg lg-img">
        <img src="/assets/accounts/bkash.png" alt={a.name} />
      </span>
    );
  if (a.kind === 'mobile' && /nagad/i.test(a.name))
    return (
      <span className="lg lg-img">
        <img src="/assets/accounts/nagad.png" alt={a.name} />
      </span>
    );
  if (a.kind === 'bank')
    return (
      <span className="lg lg-bank" aria-hidden="true">
        <svg viewBox="0 0 40 40">
          <path className="lg-roof" d="M6 15 20 6l14 9z" fill="#2563EB" />
          <rect x="6" y="15" width="28" height="2.6" rx="1" fill="#1D4ED8" />
          <g fill="#3B82F6">
            <rect className="lg-col" x="9" y="19.5" width="3.4" height="10" rx="1" />
            <rect className="lg-col" x="15.2" y="19.5" width="3.4" height="10" rx="1" />
            <rect className="lg-col" x="21.4" y="19.5" width="3.4" height="10" rx="1" />
            <rect className="lg-col" x="27.6" y="19.5" width="3.4" height="10" rx="1" />
          </g>
          <rect x="5" y="31" width="30" height="3" rx="1.2" fill="#1D4ED8" />
          <circle cx="20" cy="11.6" r="1.7" fill="#fff" />
        </svg>
        <b>Bank</b>
      </span>
    );
  if (a.kind === 'cash')
    return (
      <span className="lg lg-cash" aria-hidden="true">
        <svg viewBox="0 0 40 40">
          <g className="lg-n2">
            <rect
              x="9"
              y="9"
              width="26"
              height="15"
              rx="2.5"
              fill="#86D1A9"
              transform="rotate(-8 22 16)"
            />
          </g>
          <g className="lg-n1">
            <rect x="5" y="15" width="28" height="16" rx="2.5" fill="#16A34A" />
            <rect
              x="7.5"
              y="17.5"
              width="23"
              height="11"
              rx="1.6"
              fill="none"
              stroke="#BBF7D0"
              strokeWidth="1"
            />
            <circle cx="19" cy="23" r="3.6" fill="#BBF7D0" />
            <text
              x="19"
              y="25.3"
              textAnchor="middle"
              fontSize="5.6"
              fontWeight="800"
              fill="#15803D"
              fontFamily="sans-serif"
            >
              ৳
            </text>
          </g>
          <g className="lg-coin">
            <circle cx="31" cy="30" r="5.2" fill="#F5B301" />
            <circle cx="31" cy="30" r="3.4" fill="none" stroke="#FDE68A" strokeWidth="1" />
          </g>
        </svg>
        <b>Hand cash</b>
      </span>
    );
  return <AccIcon a={a} />;
}

/** ‹ Month › with "Back to this month" (demo monNav). `href` builds the link for a month. */
export function MonthNav({
  month,
  max,
  current,
  href,
}: {
  month: string;
  /** last month you can go to */
  max: string;
  /** this month */
  current: string;
  href: (m: string) => string;
}) {
  return (
    <div className="row" style={{ gap: 8 }}>
      <Link className="ibtn" href={href(shiftMonth(month, -1))} aria-label="Previous month">
        ‹
      </Link>
      <b className="ac-mon">{monthLabel(month)}</b>
      {month >= max ? (
        <button type="button" className="ibtn" aria-label="Next month" disabled>
          ›
        </button>
      ) : (
        <Link className="ibtn" href={href(shiftMonth(month, 1))} aria-label="Next month">
          ›
        </Link>
      )}
      {month !== current ? (
        <Link className="btn sm" href={href(current)}>
          Back to this month
        </Link>
      ) : null}
    </div>
  );
}

/** What an entry is, in a few words (demo acDesc). */
export const entryDesc = (t: AccountTransaction) =>
  t.type === 'transfer'
    ? `Transfer ${t.account.name} → ${t.toAccount?.name ?? ''}`
    : t.category === 'stock'
      ? 'Product purchase'
      : t.party
        ? `${t.categoryLabel} · ${t.party}`
        : t.categoryLabel;

export const ENTRY_TYPE: Record<AccountTransaction['type'], string> = {
  income: 'Income',
  expense: 'Expense',
  transfer: 'Transfer',
};

/** Small 30-day balance line (demo ab-sp). */
export function Spark({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const pts = values
    .map(
      (v, i) =>
        `${((i * 100) / (values.length - 1)).toFixed(1)},${(26 - ((v - min) / (max - min || 1)) * 22).toFixed(1)}`,
    )
    .join(' ');
  return (
    <svg className="ab-sp" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
      <polyline
        points={pts}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
