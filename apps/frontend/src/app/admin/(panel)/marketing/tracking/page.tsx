import { type TrackingSettings, canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { TrackingForm } from '@/components/admin/tracking-form';
import { PageHeader } from '@/components/admin/ui';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { saveTracking } from './actions';

export const metadata: Metadata = { title: 'Pixels & tracking' };

const EVENTS: [string, string, string][] = [
  ['Page view', 'Every page', 'PageView · page_view'],
  ['View content', 'Product page opened', 'ViewContent · view_item'],
  ['Add to cart', 'Add to cart / Buy it with', 'AddToCart · add_to_cart'],
  ['Initiate checkout', 'Checkout page or Buy now popup', 'InitiateCheckout · begin_checkout'],
  [
    'Purchase',
    'Order confirmation page (once per order, order total in BDT)',
    'Purchase · purchase · PlaceAnOrder',
  ],
];

/** Marketing → Pixels & tracking: Meta, Google and TikTok pixels on the storefront. */
export default async function TrackingPage() {
  const [user, settings] = await Promise.all([
    getCurrentAdmin(),
    adminApi<TrackingSettings>('/settings/tracking'),
  ]);
  const readOnly = !canManage(user, 'marketing');
  return (
    <>
      {readOnly ? <ReadOnlyNotice /> : null}
      <PageHeader
        title="Pixels & tracking"
        description="Ad pixels on your storefront, so Facebook, Google and TikTok can measure and optimise your ads."
      />
      <div className="grid gap-6 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <TrackingForm settings={settings} action={saveTracking} readOnly={readOnly} />
        </div>
        <section className="admin-card overflow-hidden xl:col-span-5 xl:self-start">
          <h2 className="border-b border-ink-700 px-6 py-4 font-bold text-fg">Events sent</h2>
          <ul className="divide-y divide-ink-700">
            {EVENTS.map(([name, when, names]) => (
              <li key={name} className="px-6 py-3">
                <p className="font-semibold text-fg">{name}</p>
                <p className="text-sm text-slate-400">{when}</p>
                <p className="mt-0.5 font-mono text-xs text-slate-500">{names}</p>
              </li>
            ))}
          </ul>
          <p className="border-t border-ink-700 px-6 py-4 text-xs text-slate-500">
            Purchases are cash-on-delivery orders, counted when placed. Fake or cancelled orders are
            still reported by the browser pixels.
          </p>
        </section>
      </div>
    </>
  );
}
