import type { Metadata } from 'next';
import { LedgerView } from '../ledger-view';

export const metadata: Metadata = { title: 'Expenses' };

/** Accounts → Expenses: money that went out. */
export default async function ExpensesPage({
  searchParams,
}: PageProps<'/admin/accounts/expenses'>) {
  return <LedgerView type="expense" sp={await searchParams} />;
}
