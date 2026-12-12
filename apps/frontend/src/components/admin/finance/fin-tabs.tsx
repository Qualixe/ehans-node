import Link from 'next/link';
import { Icon } from '../demo-icon';

export type FinTab = 'overview' | 'book' | 'income' | 'expense' | 'suppliers' | 'salary';

const TABS: [FinTab, string, string, 'grid' | 'hist' | 'plus' | 'cash' | 'box' | 'users'][] = [
  ['overview', 'Overview', '/admin/accounts', 'grid'],
  ['book', 'Cash book', '/admin/accounts/cash-book', 'hist'],
  ['income', 'Income', '/admin/accounts/income', 'plus'],
  ['expense', 'Expenses', '/admin/accounts/expenses', 'cash'],
  ['suppliers', 'Suppliers', '/admin/accounts/suppliers', 'box'],
  ['salary', 'Salary', '/admin/accounts/salary', 'users'],
];

/** Accounts tabs (client's Accounts demo AC_TABS: Overview, Cash book, Income, Expenses, Suppliers, Salary). */
export function FinTabs({ on }: { on: FinTab | null }) {
  return (
    <div className="tabs mk-tabs" style={{ width: 'max-content', maxWidth: '100%' }}>
      {TABS.map(([k, l, href, icon]) => (
        <Link key={k} href={href} className={on === k ? 'on' : undefined}>
          <Icon name={icon} />
          {l}
        </Link>
      ))}
    </div>
  );
}
