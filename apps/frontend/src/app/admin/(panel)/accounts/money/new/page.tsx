import { canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import { MoneyAccountForm } from '@/components/admin/accounts-forms';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { PageHeader } from '@/components/admin/ui';
import { getCurrentAdmin } from '@/lib/admin/session';
import { saveMoneyAccount } from '../../actions';

export const metadata: Metadata = { title: 'Add money account' };

export default async function NewMoneyAccountPage() {
  const user = await getCurrentAdmin();
  if (!canManage(user, 'accounts')) return <ReadOnlyNotice />;
  return (
    <>
      <PageHeader
        title="Add money account"
        description="A cash box, a bKash/Nagad number or a bank account."
      />
      <MoneyAccountForm account={null} action={saveMoneyAccount.bind(null, null)} />
    </>
  );
}
