import { type PanelSettings, type StoreSettings, canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { PanelSettingsCards } from '@/components/admin/panel-settings-cards';
import { StoreSettingsForm } from '@/components/admin/store-settings-form';
import { PageHeader } from '@/components/admin/ui';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { saveStoreSettings } from './actions';

export const metadata: Metadata = { title: 'Store settings' };

/** Settings → Store settings. */
export default async function StoreSettingsPage() {
  const [user, settings, panel] = await Promise.all([
    getCurrentAdmin(),
    adminApi<StoreSettings>('/settings/store'),
    adminApi<PanelSettings>('/settings/panel'),
  ]);
  const readOnly = !canManage(user, 'settings');
  return (
    <>
      {readOnly ? <ReadOnlyNotice /> : null}
      <PageHeader
        title="Store settings"
        description="Contact details, online ordering and delivery charges."
      />
      <StoreSettingsForm settings={settings} action={saveStoreSettings} readOnly={readOnly} />
      <PanelSettingsCards settings={panel} readOnly={readOnly} />
    </>
  );
}
