import type { ProductDetail } from './catalog.types.js';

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
} as const;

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
  isActive: boolean;
}

export interface AdminLandingPage extends LandingPageInput {
  id: string;
  heroImage: string | null;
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
  product: ProductDetail;
}

export const LANDING_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
