import Link from 'next/link';

export type FinTab = 'overview' | 'income' | 'expense' | 'suppliers' | 'salary' | 'bank' | 'pl';

const TABS: [FinTab, string, string][] = [
  ['overview', 'Dashboard', '/admin/accounts'],
  ['income', 'Income & COD', '/admin/accounts/transactions?type=income'],
  ['expense', 'Expenses', '/admin/accounts/transactions?type=expense'],
  ['suppliers', 'Suppliers', '/admin/accounts/suppliers'],
  ['salary', 'Salary & bills', '/admin/accounts/salary'],
  ['bank', 'Bank & cash', '/admin/accounts/bank'],
  ['pl', 'Profit & loss', '/admin/accounts/profit-loss'],
];

/** Accounts hub tabs (client's final demo FIN_TABS). */
export function FinTabs({ on }: { on: FinTab | null }) {
  return (
    <div className="fin-tabs">
      {TABS.map(([k, l, href]) => (
        <Link key={k} href={href} className={on === k ? 'on' : undefined}>
          {l}
        </Link>
      ))}
    </div>
  );
}
