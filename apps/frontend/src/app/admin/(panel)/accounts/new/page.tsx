import {
  type MoneyAccount,
  type TransactionType,
  TRANSACTION_TYPES,
  canManage,
} from '@ehans/shared';
import type { Metadata } from 'next';
import { TransactionForm } from '@/components/admin/accounts-forms';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { PageHeader } from '@/components/admin/ui';
import { dhakaToday } from '@/lib/admin/format';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { saveTransaction } from '../actions';

export const metadata: Metadata = { title: 'Record money' };

/** Accounts → Add expense / income / transfer (?type=expense&category=ads). */
export default async function NewTransactionPage({
  searchParams,
}: PageProps<'/admin/accounts/new'>) {
  const sp = await searchParams;
  const type: TransactionType = TRANSACTION_TYPES.includes(sp.type as TransactionType)
    ? (sp.type as TransactionType)
    : 'expense';
  const [user, accounts] = await Promise.all([
    getCurrentAdmin(),
    adminApi<MoneyAccount[]>('/accounts/money'),
  ]);
  if (!canManage(user, 'accounts')) return <ReadOnlyNotice />;
  return (
    <>
      <PageHeader
        title="Record money"
        description="Expenses lower your profit; stock purchases and owner withdrawals don't (see Profit & loss)."
      />
      <TransactionForm
        accounts={accounts}
        initialType={type}
        initialCategory={typeof sp.category === 'string' ? sp.category : null}
        today={dhakaToday()}
        action={saveTransaction}
      />
    </>
  );
}
