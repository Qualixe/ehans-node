import { type BdCourierKeyView, canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { FraudKeyCard } from '@/components/admin/fraud-key-card';
import { FraudSwitch } from '@/components/admin/panel/fraud-switch';
import { PageHeader } from '@/components/admin/ui';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Fraud checker settings' };

/** Settings → Fraud checker: the on/off switch and the BD Courier API key behind every fraud check. */
export default async function FraudSettingsPage() {
  const [user, key] = await Promise.all([
    getCurrentAdmin(),
    adminApi<BdCourierKeyView>('/fraud-key'),
  ]);
  const readOnly = !canManage(user, 'settings');
  return (
    <>
      {readOnly ? <ReadOnlyNotice /> : null}
      <PageHeader
        title="Fraud checker"
        description="The BD Courier key behind the fraud check on orders, the Fraud checker page and the automatic check at checkout. Off = no numbers are looked up anywhere (saved results stay)."
      >
        <FraudSwitch on={key.on} canManage={!readOnly} />
      </PageHeader>
      <FraudKeyCard initial={key} readOnly={readOnly} />
    </>
  );
}
