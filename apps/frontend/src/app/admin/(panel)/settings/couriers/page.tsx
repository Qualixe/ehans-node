import { type BdCourierKeyView, canManage, type CourierSettingsView } from '@ehans/shared';
import type { Metadata } from 'next';
import { CourierSettingsForm } from '@/components/admin/courier-settings-form';
import { FraudKeyCard } from '@/components/admin/fraud-key-card';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { PageHeader } from '@/components/admin/ui';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Couriers' };

/** Settings → Couriers: Steadfast and Pathao merchant API keys (used to book parcels). */
export default async function CourierSettingsPage() {
  const [user, view, fraudKey] = await Promise.all([
    getCurrentAdmin(),
    adminApi<CourierSettingsView>('/couriers'),
    adminApi<BdCourierKeyView>('/fraud-key'),
  ]);
  const readOnly = !canManage(user, 'settings');
  return (
    <>
      {readOnly ? <ReadOnlyNotice /> : null}
      <PageHeader
        title="Couriers"
        description="Keys for booking parcels and for the BD Courier fraud check. Secrets are never shown again once saved."
      />
      <div className="space-y-6">
        <CourierSettingsForm initial={view} readOnly={readOnly} />
        <FraudKeyCard initial={fraudKey} readOnly={readOnly} />
      </div>
    </>
  );
}
