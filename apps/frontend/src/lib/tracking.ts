import type { TrackingEvent, TrackingPayload } from '@ehans/shared';

/**
 * Sends a storefront event to whichever pixels Marketing → Pixels & tracking turned on
 * (Meta, Google, TikTok). Browser only; a pixel that isn't loaded is skipped. Pixel scripts load
 * after the page is interactive, so an early event waits briefly for them.
 */

type Fbq = (...args: unknown[]) => void;
type Gtag = (...args: unknown[]) => void;
interface Ttq {
  track: (event: string, data?: Record<string, unknown>, options?: Record<string, unknown>) => void;
  page: () => void;
}
interface PixelWindow {
  fbq?: Fbq;
  gtag?: Gtag;
  ttq?: Ttq;
  __ehansPixels?: {
    facebook: boolean;
    google: boolean;
    tiktok: boolean;
    /** Purchase goes to Meta from the server when the order is confirmed / delivered */
    metaPurchaseDelayed?: boolean;
  };
}

const pixelWindow = () => window as unknown as PixelWindow;

const GOOGLE_EVENT: Record<TrackingEvent, string> = {
  ViewContent: 'view_item',
  AddToCart: 'add_to_cart',
  InitiateCheckout: 'begin_checkout',
  Purchase: 'purchase',
};
// cash on delivery: the order is placed, not paid, so TikTok's "PlaceAnOrder"
const TIKTOK_EVENT: Record<TrackingEvent, string> = {
  ViewContent: 'ViewContent',
  AddToCart: 'AddToCart',
  InitiateCheckout: 'InitiateCheckout',
  Purchase: 'PlaceAnOrder',
};

/** Runs `fn` once the configured pixel scripts have defined their globals (gives up after ~6 s). */
function whenReady(fn: (w: PixelWindow) => void, tries = 20) {
  const w = pixelWindow();
  const on = w.__ehansPixels;
  if (!on) return; // no pixels configured
  const ready =
    (!on.facebook || typeof w.fbq === 'function') &&
    (!on.google || typeof w.gtag === 'function') &&
    (!on.tiktok || typeof w.ttq?.track === 'function');
  if (ready || tries <= 0) fn(w);
  else window.setTimeout(() => whenReady(fn, tries - 1), 300);
}

/** The same event with the same data twice within a second is one event (React re-runs effects). */
let last: { key: string; at: number } | null = null;
function isRepeat(key: string): boolean {
  const now = Date.now();
  const repeat = last !== null && last.key === key && now - last.at < 1000;
  last = { key, at: now };
  return repeat;
}

export function trackEvent(event: TrackingEvent, p: TrackingPayload): void {
  if (typeof window === 'undefined') return;
  if (isRepeat(`${event}|${JSON.stringify(p)}`)) return;
  whenReady((w) => {
    const value = Math.max(0, Math.round(p.value));
    // the order number lets Meta / TikTok drop a repeated Purchase for the same order
    const eventId = p.orderNumber ? `order-${p.orderNumber}` : undefined;
    try {
      // event delay: Meta's Purchase is sent by the server later (Google / TikTok still get it now)
      const skipMeta = event === 'Purchase' && w.__ehansPixels?.metaPurchaseDelayed === true;
      if (!skipMeta)
        w.fbq?.(
          'track',
          event,
          {
            value,
            currency: 'BDT',
            content_ids: p.contentIds,
            content_type: 'product',
            ...(p.contentName ? { content_name: p.contentName } : {}),
            ...(p.numItems ? { num_items: p.numItems } : {}),
          },
          eventId ? { eventID: eventId } : undefined,
        );
      w.gtag?.('event', GOOGLE_EVENT[event], {
        value,
        currency: 'BDT',
        items: p.contentIds.map((id) => ({ item_id: id })),
        ...(p.orderNumber ? { transaction_id: p.orderNumber } : {}),
      });
      w.ttq?.track(
        TIKTOK_EVENT[event],
        {
          value,
          currency: 'BDT',
          content_type: 'product',
          contents: p.contentIds.map((id) => ({ content_id: id })),
        },
        eventId ? { event_id: eventId } : undefined,
      );
    } catch {
      // a broken pixel must never break the shop
    }
  });
}

/** Client-side navigation: Meta and TikTok need a PageView, Google a page_view. */
export function trackPageView(path: string): void {
  if (typeof window === 'undefined') return;
  whenReady((w) => {
    try {
      w.fbq?.('track', 'PageView');
      w.gtag?.('event', 'page_view', { page_path: path, page_location: window.location.href });
      w.ttq?.page();
    } catch {
      // ignore
    }
  });
}

const PURCHASE_KEY = 'ehans-tracked-orders';

/** Purchase fires once per order per browser (reloading the confirmation page doesn't repeat it). */
export function trackPurchaseOnce(orderNumber: string, p: Omit<TrackingPayload, 'orderNumber'>) {
  let done: string[] = [];
  try {
    done = JSON.parse(window.localStorage.getItem(PURCHASE_KEY) ?? '[]') as string[];
  } catch {
    done = [];
  }
  if (done.includes(orderNumber)) return;
  trackEvent('Purchase', { ...p, orderNumber });
  try {
    window.localStorage.setItem(PURCHASE_KEY, JSON.stringify([...done, orderNumber].slice(-50)));
  } catch {
    // storage unavailable: the order number still deduplicates on Meta / TikTok
  }
}
