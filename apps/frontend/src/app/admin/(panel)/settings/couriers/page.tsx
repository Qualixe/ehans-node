import { canManage, type CourierSettingsView } from '@ehans/shared';
import type { Metadata } from 'next';
import { CourierSettingsForm } from '@/components/admin/courier-settings-form';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { PageHeader } from '@/components/admin/ui';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Couriers' };

/** Settings → Couriers: Steadfast and Pathao merchant API keys (used to book parcels). */
export default async function CourierSettingsPage() {
  const [user, view] = await Promise.all([
    getCurrentAdmin(),
    adminApi<CourierSettingsView>('/couriers'),
  ]);
  const readOnly = !canManage(user, 'settings');
  return (
    <>
      {readOnly ? <ReadOnlyNotice /> : null}
      <PageHeader
        title="Couriers"
        description="Keys for booking parcels from the order panel. Secrets are never shown again once saved."
      />
      <CourierSettingsForm initial={view} readOnly={readOnly} />
    </>
  );
}
