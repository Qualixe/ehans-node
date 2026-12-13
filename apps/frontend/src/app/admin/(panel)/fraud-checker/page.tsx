import {
  type BdCourierKeyView,
  canManage,
  canView,
  type FraudCheckerPage,
  type SecuritySettings,
} from '@ehans/shared';
import type { Metadata } from 'next';
import { FraudSources, FraudTabs } from '@/components/admin/panel/fraud-sources';
import { FraudCheckerScreen } from '@/components/admin/panel/ops-pages';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Fraud checker' };

/** Look up any number's courier history (BD Courier), plus orders waiting to confirm; Integrations tab. */
export default async function FraudCheckerRoute({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const [{ tab }, user] = await Promise.all([searchParams, getCurrentAdmin()]);
  const canSettings = canView(user, 'settings');
  const keyView = canSettings ? await adminApi<BdCourierKeyView>('/fraud-key') : null;
  const current = keyView?.sources.find((s) => s.id === keyView.source);
  const main = current
    ? current.ready
      ? current.name
      : `${current.name} (not connected)`
    : 'BD Courier';
  if (tab === 'sources') {
    const security = await adminApi<SecuritySettings>('/ops/security').catch(() => null);
    return (
      <>
        <FraudTabs
          on="sources"
          main={main}
          switchOn={keyView?.on ?? null}
          canSwitch={canManage(user, 'settings')}
        />
        <FraudSources
          keyView={keyView}
          security={security}
          canSettings={canSettings}
          canManageSettings={canManage(user, 'settings')}
        />
      </>
    );
  }
  const page = await adminApi<FraudCheckerPage>('/ops/fraud');
  return (
    <>
      <FraudTabs
        on="check"
        main={main}
        switchOn={keyView?.on ?? null}
        canSwitch={canManage(user, 'settings')}
      />
      <FraudCheckerScreen page={page} manage={canManage(user, 'orders')} />
    </>
  );
}
