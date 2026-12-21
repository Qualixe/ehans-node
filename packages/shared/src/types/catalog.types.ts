/**
 * Public catalog API contract (GET /api/v1/catalog/*).
 * Money values are integer taka.
 */

export interface CategorySummary {
  id: string;
  slug: string;
  name: string;
  image: string | null;
}

export interface CategoryNode extends CategorySummary {
  description: string | null;
  productCount: number;
  children: CategorySummary[];
}

export interface ProductImageDto {
  url: string;
  alt: string;
}

/** Everything a product card (grid, slider, search result, cart line) needs. */
export interface ProductCard {
  id: string;
  slug: string;
  name: string;
  price: number;
  compareAtPrice: number | null;
  /** Rounded percentage off compareAtPrice, or null when not discounted. */
  discountPercent: number | null;
  image: ProductImageDto | null;
  hoverImage: ProductImageDto | null;
  ratingAverage: number | null;
  ratingCount: number;
  inStock: boolean;
  category: CategorySummary;
  /** True when the product has selectable options (quick view must pick a variant). */
  hasVariants: boolean;
  /** True when the product has Bundle & Save offers (the card's Add to cart opens quick view to pick one). */
  hasBundles?: boolean;
  /**
   * The price product cards show instead of `price`: the first Bundle & Save offer's total when
   * it is more than one piece, else the first in-stock variant's price when it differs from
   * `price` (what the product page opens with). Absent = show `price` / `compareAtPrice`.
   * Display only: never used for totals.
   */
  cardPrice?: number;
  cardCompareAtPrice?: number | null;
}

/** A variant of a cross-sell product (picked in its row on the product page). */
export interface CrossSellVariant {
  id: string;
  title: string;
  price: number;
  compareAtPrice: number | null;
  inStock: boolean;
  image: ProductImageDto | null;
}

/** "Buy it with" / "Complete your …" product: a card plus its variants (empty without options). */
export interface CrossSellCard extends ProductCard {
  variants: CrossSellVariant[];
}

/**
 * How the product page shows an option's values: plain buttons (default), round colour swatches
 * (`swatches`: value → "#rrggbb") or the photo of a variant with that value.
 */
export const PRODUCT_OPTION_DISPLAYS = ['buttons', 'color', 'image'] as const;
export type ProductOptionDisplay = (typeof PRODUCT_OPTION_DISPLAYS)[number];
export const PRODUCT_OPTION_DISPLAY_LABELS: Record<ProductOptionDisplay, string> = {
  buttons: 'Buttons',
  color: 'Color',
  image: 'Image',
};

export interface ProductOptionDto {
  name: string;
  values: string[];
  /** value → colour ("#rrggbb"), used when `display` is "color" */
  swatches: Record<string, string> | null;
  display: ProductOptionDisplay;
}

export interface ProductVariantDto {
  id: string;
  title: string;
  options: string[];
  price: number;
  compareAtPrice: number | null;
  stock: number;
  imageUrl: string | null;
}

export interface ProductBundleDto {
  quantity: number;
  title: string;
  /** Older bundles: percent off the unit price (used only when `price` is null). */
  discountPercent: number;
  /** Sale price for all `quantity` pieces (taka); null = `discountPercent` off. */
  price: number | null;
  /** Regular price for all the pieces, shown crossed out. */
  compareAtPrice: number | null;
  /** Optional line under the title, e.g. "৳175/Pcs". */
  perPieceText: string | null;
  /** Package picture (landing pages); null = one of the product's photos. */
  image: string | null;
  badge: string | null;
  freeDelivery: boolean;
  isDefault: boolean;
}

type BundlePricing = Pick<ProductBundleDto, 'quantity' | 'discountPercent' | 'price'>;

/**
 * Taka taken off `quantity` pieces at `unitPrice` by a bundle (whole taka, never below zero).
 * A fixed-price bundle takes off the difference to its price per bundle, spread over the
 * pieces (3 for ৳999 at ৳400 each = ৳201 off 3 pieces); an older one takes its percent off.
 * Same rule on the product page, in the cart and at checkout (the API prices the order).
 */
export function bundleDiscount(unitPrice: number, quantity: number, bundle: BundlePricing): number {
  const full = unitPrice * quantity;
  if (bundle.price === null) return Math.round((full * bundle.discountPercent) / 100);
  const offPerBundle = Math.max(0, unitPrice * bundle.quantity - bundle.price);
  return Math.min(full, Math.round((offPerBundle * quantity) / bundle.quantity));
}

/**
 * Taka added to `quantity` pieces when a fixed-price bundle costs more than its pieces one by
 * one (3 for ৳550 at ৳183 each = ৳1 more): the bundle always sells at the price set in the
 * admin. Zero for every other bundle (then `bundleDiscount` applies).
 */
export function bundleSurcharge(
  unitPrice: number,
  quantity: number,
  bundle: BundlePricing,
): number {
  if (bundle.price === null) return 0;
  const overPerBundle = Math.max(0, bundle.price - unitPrice * bundle.quantity);
  return Math.round((overPerBundle * quantity) / bundle.quantity);
}

/** `quantity` pieces at `unitPrice` sold under `bundle`: its set price (whole taka). */
export function bundleTotal(unitPrice: number, quantity: number, bundle: BundlePricing): number {
  return (
    unitPrice * quantity -
    bundleDiscount(unitPrice, quantity, bundle) +
    bundleSurcharge(unitPrice, quantity, bundle)
  );
}

/**
 * Thank-you offer for a pack (one of the product's Bundle & Save offers) or one piece: the
 * regular price of those pieces (the bundle's price for a pack) at `percent` off. A pack is
 * priced per piece in whole taka, so the order line is pieces × price exactly.
 * With percent 0 there is no extra discount: one piece costs its price and a pack the bundle
 * price, crossed out against the higher "was" price (`was` per piece, the pack's compare-at).
 */
export function postOfferPackPrice(
  unitPrice: number,
  pack: (BundlePricing & { compareAtPrice?: number | null }) | null,
  percent: number,
  was?: number | null,
): { perPiece: number; total: number; compareAt: number } {
  const quantity = pack && pack.quantity > 1 ? pack.quantity : 1;
  const full = unitPrice * quantity;
  if (percent <= 0) {
    const regular = quantity === 1 ? unitPrice : full - bundleDiscount(unitPrice, quantity, pack!);
    const perPiece = quantity === 1 ? unitPrice : Math.max(1, Math.round(regular / quantity));
    const total = perPiece * quantity;
    const compareAt = Math.max(
      full,
      was ? was * quantity : 0,
      quantity > 1 ? (pack?.compareAtPrice ?? 0) : 0,
    );
    return { perPiece, total, compareAt };
  }
  if (quantity === 1) {
    // as postPurchasePrice(): rounded to 10 taka, never free, never above
    const p = Math.round((unitPrice * (1 - percent / 100)) / 10) * 10;
    const one = p > 0 && p < unitPrice ? p : unitPrice;
    return { perPiece: one, total: one, compareAt: unitPrice };
  }
  const regular = full - bundleDiscount(unitPrice, quantity, pack!);
  const perPiece = Math.max(1, Math.round((regular * (1 - percent / 100)) / quantity));
  return { perPiece, total: perPiece * quantity, compareAt: full };
}

/** What a bundle card shows: the total for its pieces, the crossed-out price and "Save N%". */
export function bundleDisplay(
  unitPrice: number,
  bundle: BundlePricing & Pick<ProductBundleDto, 'compareAtPrice'>,
): { total: number; compareAt: number | null; savePercent: number } {
  const full = unitPrice * bundle.quantity;
  const total = bundleTotal(unitPrice, bundle.quantity, bundle);
  const was =
    bundle.price === null ? (bundle.discountPercent ? full : null) : bundle.compareAtPrice;
  const compareAt = was !== null && was > total ? was : null;
  return {
    total,
    compareAt,
    savePercent: compareAt ? Math.round((1 - total / compareAt) * 100) : 0,
  };
}

export interface ProductSpecification {
  label: string;
  value: string;
}

export interface ProductDetail extends ProductCard {
  sku: string;
  brand: string | null;
  tags: string[];
  shortDescription: string | null;
  /** Trusted HTML authored in the admin. */
  descriptionHtml: string | null;
  specifications: ProductSpecification[];
  images: ProductImageDto[];
  stock: number;
  soldCount: number;
  options: ProductOptionDto[];
  variants: ProductVariantDto[];
  /** false: hide the variant dropdown and sell the default (first in-stock) variant. */
  variantPickerEnabled: boolean;
  bundles: ProductBundleDto[];
  buyWith: CrossSellCard[];
  upsells: CrossSellCard[];
  /** Admin-set headings for the two sections (null = template default). */
  buyWithTitle: string | null;
  upsellTitle: string | null;
  related: ProductCard[];
  breadcrumbs: CategorySummary[];
  /** sold even when out of stock */
  preorder: boolean;
  /** Most pieces of this product one order may hold (quantityLimit()); the cart stops there. */
  orderLimit: number;
  /** FAQ tab: "default" = Content → FAQs (Products topic), "custom" = `faqs` */
  faqSource: ProductFaqSource;
  /** the product's own questions (FAQ tab when faqSource is "custom") */
  faqs: { question: string; answer: string }[];
  /** Uploaded product videos, shown as "ভিডিওতে দেখুন" (each with its cover picture). */
  videos: ProductVideo[];
}

/** The home page "Trending Items" grid: the first page of a collection in manual order. */
export interface HomeProductGrid {
  title: string;
  category: CategorySummary;
  items: ProductCard[];
  total: number;
  pageSize: number;
}

export interface HomeCatalog {
  /** Home category row, in home order. */
  categories: CategorySummary[];
  /** Null when the grid collection does not exist. */
  trending: HomeProductGrid | null;
  /** Best sellers (404 page, product page "popular"). */
  popular: ProductCard[];
}

/** `manual` = the collection's own order (requires `category`). */
export type ProductSort =
  'manual' | 'featured' | 'newest' | 'price-asc' | 'price-desc' | 'best-selling';

export interface ProductListResponse {
  items: ProductCard[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  priceRange: { min: number; max: number };
}

/** A product video and its cover (null = a product photo covers it). */
export interface ProductVideo {
  /** /uploads/product-videos/<id>.mp4|webm */
  src: string;
  /** /uploads/product-video-posters/<id>.jpg (uploaded, or a frame taken from the video) */
  poster: string | null;
}

/** Where a product's FAQ tab comes from (product form → FAQ: Default / Custom). */
export const PRODUCT_FAQ_SOURCES = ['default', 'custom'] as const;
export type ProductFaqSource = (typeof PRODUCT_FAQ_SOURCES)[number];

// ---------------------------------------------------------------- product reviews (storefront)

export const REVIEW_SORTS = ['recent', 'highest', 'lowest'] as const;
export type ReviewSort = (typeof REVIEW_SORTS)[number];
export const REVIEW_SORT_LABELS: Record<ReviewSort, string> = {
  recent: 'Most recent',
  highest: 'Highest rating',
  lowest: 'Lowest rating',
};
export const REVIEW_LIMITS = { name: 60, email: 120, title: 150, body: 3000 } as const;
/** Words under the stars in the "Write a review" popup, 1 → 5. */
export const REVIEW_RATING_WORDS = ['Bad', 'Not great', 'Okay', 'Good', 'Great'] as const;

/** An approved review as the product page shows it. */
export interface PublicReview {
  id: string;
  name: string;
  rating: number;
  title: string | null;
  body: string;
  createdAt: string;
}

export interface ProductReviewsPage {
  /** Approved reviews only. `breakdown[0]` = 5 stars … `breakdown[4]` = 1 star. */
  summary: { average: number; count: number; breakdown: number[] };
  items: PublicReview[];
  page: number;
  totalPages: number;
}

/** The storefront "Write a review" popup; saved as pending until staff approve it. */
export interface ReviewInput {
  rating: number;
  title?: string | null;
  body: string;
  name: string;
  email?: string | null;
}
