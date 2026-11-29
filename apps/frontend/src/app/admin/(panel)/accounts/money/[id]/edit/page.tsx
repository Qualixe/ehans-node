import { type MoneyAccount, canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { MoneyAccountForm } from '@/components/admin/accounts-forms';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { PageHeader } from '@/components/admin/ui';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { saveMoneyAccount } from '../../../actions';

export const metadata: Metadata = { title: 'Edit money account' };

export default async function EditMoneyAccountPage({
  params,
}: PageProps<'/admin/accounts/money/[id]/edit'>) {
  const { id } = await params;
  const [user, accounts] = await Promise.all([
    getCurrentAdmin(),
    adminApi<MoneyAccount[]>('/accounts/money'),
  ]);
  const account = accounts.find((a) => a.id === id);
  if (!account) notFound();
  if (!canManage(user, 'accounts')) return <ReadOnlyNotice />;
  return (
    <>
      <PageHeader
        title={account.name}
        description="Changing the opening balance changes every balance after it."
      />
      <MoneyAccountForm account={account} action={saveMoneyAccount.bind(null, account.id)} />
    </>
  );
}
