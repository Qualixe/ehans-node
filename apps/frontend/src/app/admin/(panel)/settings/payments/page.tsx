import { canManage, type PaymentSettingsView } from '@ehans/shared';
import type { Metadata } from 'next';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { NagadSettingsForm, SslSettingsForm } from '@/components/admin/gateway-settings-forms';
import { ManualPaymentsForm } from '@/components/admin/manual-payments-form';
import { PaymentSettingsForm } from '@/components/admin/payment-settings-form';
import { PageHeader, StatCard } from '@/components/admin/ui';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Payments' };

const tk = (n: number) => `৳${n.toLocaleString('en-US')}`;

/** Settings → Payments: bKash online payment (glowy's bKash Tokenized Checkout). */
export default async function PaymentSettingsPage() {
  const [user, data] = await Promise.all([
    getCurrentAdmin(),
    adminApi<PaymentSettingsView>('/payments/overview'),
  ]);
  const readOnly = !canManage(user, 'settings');
  const { bkash, stats } = data;
  return (
    <>
      {readOnly ? <ReadOnlyNotice /> : null}
      <PageHeader
        title="Payments"
        description="Let customers pay by bKash / Nagad Send Money on the checkout page, or online with bKash, Nagad or cards (SSLCommerz) in Buy now and on landing pages. Cash on delivery is always offered."
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Paid online · 30 days"
          value={tk(stats.paidAmount)}
          sub={`${stats.paid} orders`}
          icon="wallet"
          tone="emerald"
        />
        <StatCard
          label="Waiting for payment"
          value={String(stats.pending)}
          sub="Cancelled after 30 minutes if unpaid"
          icon="clock"
        />
        <StatCard
          label="Failed or cancelled · 30 days"
          value={String(stats.failed)}
          sub={`${stats.refunded} refunded`}
          icon="alert"
          tone="amber"
        />
      </div>
      <div className="space-y-6">
        <ManualPaymentsForm initial={data.manual} readOnly={readOnly} />
        <PaymentSettingsForm initial={bkash} readOnly={readOnly} />
        <NagadSettingsForm initial={data.nagad} readOnly={readOnly} />
        <SslSettingsForm initial={data.sslcommerz} readOnly={readOnly} />
      </div>
    </>
  );
}
