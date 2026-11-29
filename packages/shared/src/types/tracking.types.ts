/**
 * Marketing → Pixels & tracking: ad-platform pixels loaded on the storefront. Only the IDs are
 * stored (they are public: every visitor's browser sees them). Empty = that pixel is off.
 */
export interface TrackingSettings {
  /** Meta (Facebook / Instagram) Pixel ID, digits only, e.g. "123456789012345". */
  facebookPixelId: string | null;
  /** Google tag: GA4 "G-XXXXXXX" or Google Ads "AW-123456789". */
  googleTagId: string | null;
  /** TikTok Pixel ID, e.g. "C1ABCDEF2GHIJKLMN3OP". */
  tiktokPixelId: string | null;
}

export const DEFAULT_TRACKING: TrackingSettings = {
  facebookPixelId: null,
  googleTagId: null,
  tiktokPixelId: null,
};

export const FACEBOOK_PIXEL_ID = /^\d{10,20}$/;
export const GOOGLE_TAG_ID = /^(G|AW|GT|DC)-[A-Z0-9]{4,20}$/;
export const TIKTOK_PIXEL_ID = /^[A-Z0-9]{15,25}$/;

/** Storefront events, named after Meta's standard events (mapped for Google and TikTok). */
export type TrackingEvent = 'ViewContent' | 'AddToCart' | 'InitiateCheckout' | 'Purchase';

export interface TrackingPayload {
  /** BDT amount of the event (product price, cart value, order total). */
  value: number;
  contentIds: string[];
  contentName?: string;
  numItems?: number;
  /** Purchase: the order number (deduplicates repeated page loads). */
  orderNumber?: string;
}
