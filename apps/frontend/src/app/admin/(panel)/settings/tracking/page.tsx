import { type TrackingSettings, canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import { ReadOnlyNotice } from '@/components/admin/feedback';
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
  const [user, settings] = await Promise.all([
    getCurrentAdmin(),
    adminApi<TrackingSettings>('/settings/tracking'),
  ]);
  const readOnly = !canManage(user, 'marketing');
  return (
    <>
      {readOnly ? <ReadOnlyNotice /> : null}
      <div className="set-grid">
        <TrackingForm settings={settings} readOnly={readOnly} />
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
            Purchases are cash-on-delivery orders, counted when placed. Fake or cancelled orders are
            still reported by the browser pixels.
          </p>
        </div>
      </div>
    </>
  );
}
