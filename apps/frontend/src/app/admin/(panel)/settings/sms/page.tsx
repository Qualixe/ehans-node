import { canManage, canView, type SmsOverview } from '@ehans/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { MarketingTabs } from '@/components/admin/marketing/marketing-tabs';
import { SmsSettingsForm } from '@/components/admin/sms-settings-form';
import { PageHeader, StatCard } from '@/components/admin/ui';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'SMS' };

const KIND: Record<string, string> = {
  placed: 'Order placed',
  confirmed: 'Confirmed',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  manual: 'Manual',
  test: 'Test',
  campaign: 'SMS campaign',
};

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', {
    timeZone: 'Asia/Dhaka',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });

/** Settings → SMS: BulkSMSBD key, order messages, balance and the latest messages. */
export default async function SmsSettingsPage() {
  const [user, data] = await Promise.all([getCurrentAdmin(), adminApi<SmsOverview>('/sms')]);
  const readOnly = !canManage(user, 'settings');
  const { settings } = data;
  return (
    <>
      {canView(user, 'marketing') ? <MarketingTabs on="sms" smsGateway /> : null}
      {readOnly ? <ReadOnlyNotice /> : null}
      <PageHeader
        title="SMS"
        description="Text customers about their orders through your BulkSMSBD account."
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Balance"
          value={data.balance === null ? '—' : `৳${data.balance.toLocaleString('en-US')}`}
          sub={
            settings.apiKeySet
              ? data.balance === null
                ? 'Could not read the balance'
                : 'BulkSMSBD account'
              : 'Add your API key'
          }
          icon="wallet"
          tone="emerald"
        />
        <StatCard
          label="Sent today"
          value={String(data.sentToday)}
          sub={settings.enabled ? 'Order SMS are on' : 'Order SMS are off'}
          icon="message"
        />
        <StatCard
          label="Failed today"
          value={String(data.failedToday)}
          sub="See the reason below"
          icon="alert"
          tone="amber"
        />
      </div>
      <SmsSettingsForm initial={settings} readOnly={readOnly} />

      <section className="admin-card mt-6 overflow-hidden">
        <h2 className="border-b border-ink-600 px-6 py-4 font-bold text-fg">Latest messages</h2>
        {data.recent.length ? (
          <div className="overflow-x-auto">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>To</th>
                  <th>Type</th>
                  <th>Message</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                {data.recent.map((r) => (
                  <tr key={r.id}>
                    <td className="whitespace-nowrap">{when(r.createdAt)}</td>
                    <td className="font-mono text-xs whitespace-nowrap">
                      {r.phone}
                      {r.orderNumber ? (
                        <Link href={`/admin/orders/${r.orderNumber}`} className="admin-link block">
                          #{r.orderNumber}
                        </Link>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap">
                      {KIND[r.kind] ?? r.kind}
                      {r.sentByName ? (
                        <span className="block text-xs text-slate-500">{r.sentByName}</span>
                      ) : null}
                    </td>
                    <td className="max-w-md text-sm">{r.body}</td>
                    <td className="text-sm">
                      {r.ok ? (
                        <span className="text-emerald-400">Sent</span>
                      ) : (
                        <span className="text-red-400">{r.error ?? 'Failed'}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-6 py-8 text-sm text-slate-500">No SMS sent yet.</p>
        )}
      </section>
    </>
  );
}
