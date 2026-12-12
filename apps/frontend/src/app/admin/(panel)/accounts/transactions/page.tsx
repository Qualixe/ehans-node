import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { LedgerView } from '../ledger-view';

export const metadata: Metadata = { title: 'All entries' };

/** Accounts → all entries (in, out and transfers). Old `?type=` links go to Income / Expenses. */
export default async function LedgerPage({
  searchParams,
}: PageProps<'/admin/accounts/transactions'>) {
  const sp = await searchParams;
  const rest = new URLSearchParams();
  for (const k of ['category', 'page']) if (typeof sp[k] === 'string') rest.set(k, sp[k] as string);
  const q = rest.size ? `?${rest}` : '';
  if (sp.type === 'income') redirect(`/admin/accounts/income${q}`);
  if (sp.type === 'expense') redirect(`/admin/accounts/expenses${q}`);
  return <LedgerView sp={sp} />;
}
