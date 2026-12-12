import type { OrderStatusName } from './admin.types.js';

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
  /** Google Tag Manager container, e.g. "GTM-ABC1234". */
  gtmId: string | null;
  /** Microsoft Clarity project ID, e.g. "k8x2abcd9q". */
  clarityId: string | null;
}

export const DEFAULT_TRACKING: TrackingSettings = {
  facebookPixelId: null,
  googleTagId: null,
  tiktokPixelId: null,
  gtmId: null,
  clarityId: null,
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

export const GTM_ID = /^GTM-[A-Z0-9]{4,10}$/;
export const CLARITY_ID = /^[a-z0-9]{6,14}$/;

/** Meta Conversions API (server-side Purchase events; the token is never sent back). */
/**
 * When the server sends Purchase to Meta (Conversions API). "placed" = at once (online payments
 * once paid); "confirmed" / "delivered" = the event waits for the order status, so fake and
 * cancelled orders never count as sales. The delayed modes need the Conversions API: the browser
 * pixel then sends no Purchase and the server sends it once per order.
 */
export const META_PURCHASE_TRIGGERS = ['placed', 'confirmed', 'delivered'] as const;
export type MetaPurchaseTrigger = (typeof META_PURCHASE_TRIGGERS)[number];
export const META_PURCHASE_TRIGGER_LABELS: Record<MetaPurchaseTrigger, string> = {
  placed: 'When the order is placed',
  confirmed: 'When the order is confirmed',
  delivered: 'When the order is delivered',
};
/** Statuses that mean the order got that far (an order may skip "confirmed" and go to "ready"). */
export const META_PURCHASE_STATUSES: Record<
  Exclude<MetaPurchaseTrigger, 'placed'>,
  readonly OrderStatusName[]
> = {
  confirmed: ['confirmed', 'ready', 'shipped', 'delivered', 'partial'],
  delivered: ['delivered', 'partial'],
};

/** GET /store/tracking: the pixel IDs, and whether the browser leaves Purchase to the server. */
export interface PublicTrackingSettings extends TrackingSettings {
  metaPurchaseDelayed: boolean;
}

export interface MetaCapiView {
  enabled: boolean;
  /** when Purchase is sent (META_PURCHASE_TRIGGERS) */
  purchaseTrigger: MetaPurchaseTrigger;
  /** "••••last4" of the saved access token */
  tokenHint: string | null;
  /** Events Manager "Test events" code (only while testing) */
  testCode: string;
}

export interface MetaCapiInput {
  enabled: boolean;
  /** empty = keep the saved token */
  token?: string | null;
  testCode: string;
  purchaseTrigger: MetaPurchaseTrigger;
}

/** Marketing → SEO (public: it goes into every storefront page). */
export interface SeoSettings {
  /** home page title in Google; empty = the store name */
  title: string;
  description: string;
  keywords: string;
  /** Google Search Console HTML-tag code (content="…") */
  googleVerification: string;
  /** Bing Webmaster Tools code */
  bingVerification: string;
  /** picture shown when a link is shared (https URL) */
  shareImage: string;
  /** structured data (rich results) */
  schemaOrganization: boolean;
  schemaProduct: boolean;
  schemaBreadcrumb: boolean;
  /** old link → new link (301) */
  redirects: { from: string; to: string }[];
}

export const DEFAULT_SEO: SeoSettings = {
  title: '',
  description: '',
  keywords: '',
  googleVerification: '',
  bingVerification: '',
  shareImage: '',
  schemaOrganization: true,
  schemaProduct: true,
  schemaBreadcrumb: true,
  redirects: [],
};
