import type { Metadata } from 'next';
import { LedgerView } from '../ledger-view';

export const metadata: Metadata = { title: 'Income' };

/** Accounts → Income: money that came in (COD payouts, advances, other income). */
export default async function IncomePage({ searchParams }: PageProps<'/admin/accounts/income'>) {
  return <LedgerView type="income" sp={await searchParams} />;
}
