import { type MetaCapiView, type TrackingSettings, canManage, canView } from '@ehans/shared';
import type { Metadata } from 'next';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { MarketingTabs } from '@/components/admin/marketing/marketing-tabs';
import { MetaCapiCard } from '@/components/admin/marketing/meta-capi-card';
import { TrackingForm } from '@/components/admin/tracking-form';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Pixels & tracking' };

const EVENTS: [string, string, string][] = [
  ['Page view', 'Every page', 'PageView · page_view'],
  ['View content', 'Product page opened', 'ViewContent · view_item'],
  ['Add to cart', 'Add to cart / Buy it with', 'AddToCart · add_to_cart'],
  [
    'Initiate checkout',
    'Checkout page, Buy now popup or landing page order form',
    'InitiateCheckout · begin_checkout',
  ],
  [
    'Purchase',
    'Order confirmation page (once per order, order total in BDT)',
    'Purchase · purchase · PlaceAnOrder',
  ],
];

/** Settings → Pixels & tracking: Meta, Google and TikTok pixels on the storefront. */
export default async function TrackingSettingsPage() {
  const [user, settings, capi] = await Promise.all([
    getCurrentAdmin(),
    adminApi<TrackingSettings>('/settings/tracking'),
    adminApi<MetaCapiView>('/settings/meta-capi'),
  ]);
  const readOnly = !canManage(user, 'marketing');
  return (
    <>
      <MarketingTabs on="tracking" smsGateway={canView(user, 'settings')} />
      {readOnly ? <ReadOnlyNotice /> : null}
      <div className="set-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <TrackingForm settings={settings} readOnly={readOnly} />
          <MetaCapiCard view={capi} readOnly={readOnly} />
        </div>
        <div className="card set-card" style={{ alignSelf: 'start' }}>
          <h2 className="section-title">Events sent</h2>
          <div className="list">
            {EVENTS.map(([name, when, names]) => (
              <div key={name} className="li">
                <div style={{ flex: 1 }}>
                  <b className="small">{name}</b>
                  <div className="small muted">{when}</div>
                </div>
                <span className="small muted">{names}</span>
              </div>
            ))}
          </div>
          <p className="small muted" style={{ margin: 0 }}>
            Purchases are counted when the order is placed (online payments once paid). With the
            Conversions API on, the server also sends each Purchase to Meta with the same event ID,
            so Meta counts it once.
          </p>
        </div>
      </div>
    </>
  );
}
