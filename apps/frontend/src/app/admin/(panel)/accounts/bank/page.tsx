import { redirect } from 'next/navigation';

/** Old Bank & cash link: it is now the Cash book. */
export default async function BankRedirect({ searchParams }: PageProps<'/admin/accounts/bank'>) {
  const sp = await searchParams;
  const account = typeof sp.account === 'string' ? sp.account : '';
  redirect(`/admin/accounts/cash-book${account ? `?account=${encodeURIComponent(account)}` : ''}`);
}
