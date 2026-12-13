import type { ProductDetail, ProductBundleDto } from './catalog.types.js';

/**
 * Landing pages (Landing Pages → All / Create): single-product sales pages for ads, at
 * /lp/<slug>. The order form is the product's Buy now popup; orders carry the page's id and
 * the source "Landing page".
 */

export interface LandingFaq {
  question: string;
  answer: string;
}

export const LANDING_LIMITS = {
  highlights: 8,
  highlight: 120,
  faqs: 12,
  question: 200,
  answer: 1000,
  /** the admin's own HTML page (pictures pasted as base64 make it big) */
  customHtml: 5_000_000,
  /** the text under one Bundle & Save pack ("৳740/Pcs") */
  packNote: 60,
} as const;

/**
 * Landing page text under each Bundle & Save pack, by pack size ("2" → "৳740/Pcs"): trimmed,
 * at most LANDING_LIMITS.packNote characters; empty and malformed entries are dropped.
 */
export function cleanPackNotes(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (!/^[1-9]\d{0,2}$/.test(k) || typeof v !== 'string') continue;
    const text = v.trim().slice(0, LANDING_LIMITS.packNote);
    if (text) out[k] = text;
  }
  return out;
}

/**
 * Written in the admin's own HTML page (Custom HTML), it becomes the real order form: product
 * choice, delivery details, totals from the API and "Order now".
 */
export const LANDING_CHECKOUT_SHORTCODE = '[checkout]';

/** Live = public and taking orders; draft = not published yet; paused = taken down. */
export const LANDING_STATUSES = ['live', 'draft', 'paused'] as const;
export type LandingStatus = (typeof LANDING_STATUSES)[number];

/** What the admin saves (the hero image is uploaded alongside). */
export interface LandingPageInput {
  title: string;
  /** URL part: /lp/<slug>; letters, digits and dashes. */
  slug: string;
  productId: string;
  headline: string;
  subheadline: string | null;
  /** Rich text shown under the offer (sanitized HTML). */
  bodyHtml: string | null;
  /** Short selling points, shown as a checklist. */
  highlights: string[];
  faqs: LandingFaq[];
  /** The order button's label ("এখনই অর্ডার করুন"). */
  ctaText: string;
  metaDescription: string | null;
  status: LandingStatus;
  /** The product's price on this page (taka); null = its catalog price. */
  offerPrice: number | null;
  /** Struck-through regular price; null = none. */
  regularPrice: number | null;
  /** One-line offer ("Free delivery today only"). */
  offerText: string | null;
  /** Tick-box add-on in the order form, at its catalog price. */
  upsellProductId: string | null;
  /** YouTube or Facebook video link. */
  videoUrl: string | null;
  showCountdown: boolean;
  showReviews: boolean;
  showWhatsapp: boolean;
  /** the product's Bundle & Save offers instead of one price (the offer price is not used) */
  showBundles: boolean;
  /** text under each pack on this page, by pack size; none = no text (else the bundle's own) */
  packNotes?: Record<string, string>;
  /**
   * The admin's own HTML page instead of the template (null = template). Shown in a sandboxed
   * frame; LANDING_CHECKOUT_SHORTCODE inside it is the order form.
   */
  customHtml: string | null;
}

export interface AdminLandingPage extends LandingPageInput {
  id: string;
  /** status === 'live' */
  isActive: boolean;
  heroImage: string | null;
  /** page views, once per browser session */
  visits: number;
  product: {
    id: string;
    name: string;
    slug: string;
    image: string | null;
    isActive: boolean;
  } | null;
  createdAt: string;
  updatedAt: string;
}

/** Orders that came from each landing page (Landing Pages list). */
export interface LandingStats {
  orders: number;
  /** delivered + partly delivered */
  delivered: number;
  /** order totals of orders that aren't cancelled, returned or fake */
  value: number;
}

/** The public page: content plus the product exactly as the product page gets it. */
/** The add-on offered in the landing page's order form. */
export interface LandingUpsell {
  productId: string;
  /** set when the product has options (its first in-stock variant) */
  variantId: string | null;
  name: string;
  price: number;
  /** its regular price when above price (struck through), else null */
  compareAtPrice: number | null;
  image: string | null;
}

export interface PublicLandingPage {
  id: string;
  slug: string;
  title: string;
  headline: string;
  subheadline: string | null;
  bodyHtml: string | null;
  highlights: string[];
  faqs: LandingFaq[];
  ctaText: string;
  heroImage: string | null;
  metaDescription: string | null;
  offerText: string | null;
  videoUrl: string | null;
  showCountdown: boolean;
  showReviews: boolean;
  showWhatsapp: boolean;
  upsell: LandingUpsell | null;
  /** text under each Bundle & Save pack, by pack size (see LandingPageInput.packNotes) */
  packNotes: Record<string, string>;
  /** the admin's own HTML page (with its [checkout] shortcode), null = the template */
  customHtml: string | null;
  /** approved reviews of the product, newest first (empty when the section is off) */
  reviews: { name: string; rating: number; body: string; createdAt: string }[];
  /** with the offer price applied (price, variants; Bundle & Save off) */
  product: ProductDetail;
}

/** Admin product choices for the landing editor. */
export interface LandingProductChoice {
  id: string;
  name: string;
  slug: string;
  image: string | null;
  isActive: boolean;
  price: number;
  compareAtPrice: number | null;
  /** its Bundle & Save offers (the editor's preview) */
  bundles: ProductBundleDto[];
}

export const LANDING_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
