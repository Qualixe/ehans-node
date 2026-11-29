import { type StoreSettings, canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import { BrandingForm } from '@/components/admin/branding-form';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { PageHeader } from '@/components/admin/ui';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { saveBranding } from '../actions';

export const metadata: Metadata = { title: 'Branding' };

/** Settings → Branding: logo and browser-tab icon. */
export default async function BrandingPage() {
  const [user, settings] = await Promise.all([
    getCurrentAdmin(),
    adminApi<StoreSettings>('/settings/store'),
  ]);
  const readOnly = !canManage(user, 'settings');
  return (
    <>
      {readOnly ? <ReadOnlyNotice /> : null}
      <PageHeader title="Branding" description="Your logo and the icon in the browser tab." />
      <BrandingForm
        logo={settings.logo}
        favicon={settings.favicon}
        action={saveBranding}
        readOnly={readOnly}
      />
    </>
  );
}
