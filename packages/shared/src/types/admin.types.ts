import type { ProductFaqSource, ProductOptionDisplay, ProductVideo } from './catalog.types.js';
/**
 * Admin (back office) contracts shared by the API and the /admin frontend.
 * Ported from glowy: App\Enums\Permission, User::accessLevel(), DashboardMetrics.
 */

/** Sections of the admin a staff member can be given access to (the owner always has all). */
export const ADMIN_SECTIONS = [
  'analytics',
  'orders',
  'pos',
  'products',
  'inventory',
  'customers',
  'content',
  'marketing',
  'shipping',
  'settings',
  'accounts',
] as const;
export type AdminSection = (typeof ADMIN_SECTIONS)[number];

export const ADMIN_SECTION_INFO: Record<AdminSection, { label: string; description: string }> = {
  // the dashboard is open to every staff member; this section is the Reports page only
  analytics: {
    label: 'Reports',
    description:
      'The sales report: profit, products, day by day and team. Everyone sees the dashboard.',
  },
  orders: {
    label: 'Orders',
    description: 'View, update, print and export orders, and add order notes.',
  },
  pos: { label: 'Point of sale', description: 'Ring up in-store and phone orders.' },
  products: { label: 'Products', description: 'Add and edit products, categories and reviews.' },
  inventory: { label: 'Inventory', description: 'Update stock levels.' },
  customers: {
    label: 'Customers',
    description: 'See customer details and reset customer passwords.',
  },
  content: {
    label: 'Content',
    description: 'Home banners, blog posts, pages, FAQs, comments and messages.',
  },
  marketing: { label: 'Marketing', description: 'Create and edit coupons.' },
  shipping: { label: 'Shipping & delivery', description: 'Shipments, couriers and delivery fees.' },
  settings: {
    label: 'Store settings',
    description: 'Store details, store status and payment settings.',
  },
  accounts: {
    label: 'Accounts & finance',
    description: 'Money accounts, income, expenses and profit reports.',
  },
};

/** "manage" = full access, "view" = read only. A missing section means no access. */
export type AccessLevel = 'view' | 'manage';
export type AdminPermissions = Partial<Record<AdminSection, AccessLevel>>;

export type AdminRole = 'owner' | 'staff';

/** The signed-in admin as returned by GET /admin/auth/me. */
export interface AdminUser {
  id: string;
  name: string;
  email: string | null;
  role: AdminRole;
  /** Effective permissions (every section is "manage" for the owner). */
  permissions: AdminPermissions;
  /** Profile photo (My account); null/absent = a cartoon face drawn from the name. */
  avatar?: string | null;
  /** Two-step login (authenticator app) is on for this account. */
  twoFactorEnabled?: boolean;
  /** Fraud & security requires two-step login and this staff member hasn't set it up yet. */
  twoFactorSetupNeeded?: boolean;
}

/** Sign-in step 1 for an account with two-step login: send the app code with this ticket. */
export interface AdminLoginChallenge {
  twoFactor: true;
  ticket: string;
}

/** Two-step login setup: type this key into the authenticator app (or open the link). */
export interface TwoFactorSetup {
  secret: string;
  otpauthUrl: string;
}

export interface AdminLoginResponse {
  /** Opaque session token; the frontend keeps it in an httpOnly cookie. */
  token: string;
  expiresAt: string;
  user: AdminUser;
}

export function accessLevel(user: Pick<AdminUser, 'permissions'>, section: AdminSection) {
  return user.permissions[section] ?? null;
}

export function canView(user: Pick<AdminUser, 'permissions'>, section: AdminSection): boolean {
  return accessLevel(user, section) !== null;
}

export function canManage(user: Pick<AdminUser, 'permissions'>, section: AdminSection): boolean {
  return accessLevel(user, section) === 'manage';
}

// ---------------------------------------------------------------- orders (names shared with the UI)

/** The order panel's statuses, in tab order. */
export const ORDER_STATUSES = [
  'pending',
  'confirmed',
  'no_answer',
  'follow_up',
  'ready',
  'shipped',
  'delivered',
  'partial',
  'returned',
  'fake',
  'cancelled',
] as const;
export type OrderStatusName = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_LABELS: Record<OrderStatusName, string> = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  no_answer: 'Call not received',
  follow_up: 'Follow up',
  ready: 'Ready for delivery',
  shipped: 'Shipped',
  delivered: 'Delivered',
  partial: 'Partial delivery',
  returned: 'Return',
  fake: 'Fake order',
  cancelled: 'Cancelled',
};

/** Still being worked on (duplicates are looked for among these). */
export const OPEN_STATUSES: readonly OrderStatusName[] = [
  'pending',
  'confirmed',
  'no_answer',
  'follow_up',
  'ready',
];
/** Waiting for the customer to confirm on the phone (the "Confirm" button shows). */
export const TO_CONFIRM_STATUSES: readonly OrderStatusName[] = [
  'pending',
  'no_answer',
  'follow_up',
];
/** Not a sale: left out of sales value and revenue, and their stock goes back. */
export const NOT_SALE_STATUSES: readonly OrderStatusName[] = ['cancelled', 'returned', 'fake'];

export const ORDER_CHANNELS = ['organic', 'social', 'direct', 'referral', 'pos'] as const;
export type OrderChannelName = (typeof ORDER_CHANNELS)[number];

export const ORDER_CHANNEL_INFO: Record<OrderChannelName, { label: string; color: string }> = {
  organic: { label: 'Organic', color: '#3b82f6' },
  social: { label: 'Social', color: '#10b981' },
  direct: { label: 'Direct', color: '#f59e0b' },
  referral: { label: 'Referral', color: '#6366f1' },
  pos: { label: 'In-store (POS)', color: '#ec4899' },
};

// ---------------------------------------------------------------- dashboard

export const DASHBOARD_RANGES = {
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  '1y': 'Last 12 months',
} as const;
export type DashboardRange = keyof typeof DASHBOARD_RANGES;

export interface MetricChange {
  value: number;
  /** Percent change vs. the previous period; null when there is nothing to compare. */
  change: number | null;
}

export interface DashboardMetrics {
  range: DashboardRange;
  storeStatus: 'live' | 'paused';
  revenue: MetricChange & { previous: number };
  orders: MetricChange & { fulfilled: number };
  customers: MetricChange & { newThisMonth: number };
  aov: MetricChange & { target: number };
  chart: { labels: string[]; gross: number[]; net: number[] };
  channels: {
    channel: OrderChannelName;
    label: string;
    color: string;
    count: number;
    percent: number;
  }[];
  topProducts: { name: string; quantity: number; revenue: number }[];
  recentOrders: {
    id: string;
    number: string;
    customerName: string;
    status: OrderStatusName;
    channel: OrderChannelName;
    total: number;
    itemCount: number;
    createdAt: string;
  }[];
  lowStock: { id: string; slug: string; name: string; stock: number; image: string | null }[];
}

/** Sidebar badges and the topbar notification feed (only what the admin may see). */
export interface AdminNavigation {
  counts: {
    pendingOrders: number;
    lowStock: number;
    pendingReviews: number;
    pendingComments: number;
    unreadMessages: number;
    /** Inbox conversations with unread messages */
    inboxUnread: number;
  };
  /** Bell feed, newest first: only sections the admin may open. */
  notifications: AdminNotification[];
}

export type AdminNotificationKind = 'order' | 'message' | 'review' | 'comment' | 'inbox';

/** One entry of the admin bell (new order, contact message, review or blog comment). */
export interface AdminNotification {
  /** `<kind>:<row id>` */
  id: string;
  kind: AdminNotificationKind;
  title: string;
  text: string;
  href: string;
  at: string;
}

// ---------------------------------------------------------------- catalog admin

export interface AdminCategory {
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
  image: string | null;
  description: string | null;
  position: number;
  showInMenu: boolean;
  homePosition: number | null;
  homeTitle: string | null;
  metaTitle: string | null;
  metaDescription: string | null;
  /** Products in this collection (memberships). */
  productCount: number;
}

/** Top-level departments with their sub-categories (admin Categories list). */
export type AdminCategoryTree = (AdminCategory & { children: AdminCategory[] })[];

/** One page of an admin list (Laravel's paginate()). */
export interface AdminPage<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export type ReviewStatusFilter = 'pending' | 'approved' | 'all';

export interface AdminReview {
  id: string;
  product: { id: string; name: string; slug: string };
  name: string;
  email: string | null;
  rating: number;
  title: string | null;
  body: string;
  isApproved: boolean;
  createdAt: string;
}

export type StockFilter = 'low' | 'out';

/** One stock line: a product variant, or a product without variants. */
export interface InventoryRow {
  kind: 'variant' | 'product';
  id: string;
  productId: string;
  productName: string;
  categoryName: string | null;
  /** Variant title (null for a product without variants). */
  variantTitle: string | null;
  sku: string | null;
  stock: number;
  price: number;
  image: string | null;
}

export interface InventoryPage extends AdminPage<InventoryRow> {
  threshold: number;
  summary: { units: number; value: number; low: number; out: number };
}

export interface StockAdjustment {
  mode: 'set' | 'add' | 'remove';
  quantity: number;
}

export const PRODUCT_STATUS_FILTERS = ['active', 'draft', 'hidden', 'low', 'out'] as const;
/** Products list tabs: Active, Draft, Hidden, Low stock, Out of stock. */
export type ProductStatusFilter = (typeof PRODUCT_STATUS_FILTERS)[number];

/** A row of the admin Products list. */
export interface AdminProductRow {
  id: string;
  name: string;
  slug: string;
  sku: string;
  brand: string | null;
  categoryName: string | null;
  price: number;
  compareAtPrice: number | null;
  /** Cost per item of the cheapest variant (the one `price` comes from); null when not entered. */
  costPerItem: number | null;
  stock: number;
  variantCount: number;
  /** The only stock line of the product (quick stock buttons); null with several variants. */
  stockLine: { kind: 'variant' | 'product'; id: string } | null;
  soldCount: number;
  isActive: boolean;
  isDraft: boolean;
  /** "Low stock" at or below this (the product's own level, else the shop default) */
  lowStockAlert: number;
  isFeatured: boolean;
  image: string | null;
}

/** Topbar search results (glowy SearchController): only sections the admin may open. */
export interface AdminSearchResults {
  term: string;
  products: AdminProductRow[];
  orders: {
    id: string;
    number: string;
    customerName: string;
    phone: string;
    status: OrderStatusName;
    total: number;
    createdAt: string;
  }[];
}

/** One variant in the product form ("Default Title" holds a simple product's details). */
export interface AdminVariantInput {
  id?: string | null;
  /** Option values in option order ([] for a product without options). */
  options: string[];
  price: number;
  compareAtPrice: number | null;
  costPerItem: number | null;
  sku: string | null;
  barcode: string | null;
  stock: number;
  weightGrams: number | null;
  /** One of the product's existing images. */
  imageId: string | null;
  /**
   * A photo joining the product in this save (picked from Content → Files): its path. Used when
   * `imageId` is empty.
   */
  imagePath?: string | null;
}

export interface AdminProductOption {
  name: string;
  values: string[];
  /** left out = "buttons" */
  display?: ProductOptionDisplay;
  /** value → "#rrggbb" for the "color" display */
  colors?: Record<string, string>;
}

/** Everything the product form edits (sent as JSON next to the uploaded images). */
export interface AdminProductInput {
  name: string;
  slug: string | null;
  sku: string | null;
  categoryId: string;
  /** Extra collections the product is listed in (the category is always one). */
  collectionIds: string[];
  brand: string | null;
  productType: string | null;
  tags: string[];
  shortDescription: string | null;
  /** Rich text; sanitized by the API. */
  description: string | null;
  isActive: boolean;
  isFeatured: boolean;
  /** Show the product page "Bundle & Save" tiers (and apply their discounts). */
  bundlesEnabled: boolean;
  /** Show the variant dropdown (off: the default variant is sold, no choice). */
  variantPickerEnabled: boolean;
  metaTitle: string | null;
  metaDescription: string | null;
  /** Existing image ids in display order (the first is the main image). */
  imageOrder: string[];
  removeImages: string[];
  /** Images chosen from Content → Files (paths), added after the new uploads. */
  libraryImages?: string[];
  options: AdminProductOption[];
  variants: AdminVariantInput[];
  /** Product page "Buy it with" checkboxes, in order. */
  buyWithIds: string[];
  /** Product page "Complete your …" list, in order. */
  upsellIds: string[];
  /** Checkout offer: the one product offered at checkout (order bump); null = none. */
  checkoutOfferId: string | null;
  /** Its percent off (BUMP_PERCENT_BOUNDS); null = BUMP_DISCOUNT_PERCENT. */
  checkoutOfferPercent?: number | null;
  /** The line under that offer at checkout (BUMP_NOTE_MAX); null = the store's text. */
  checkoutOfferNote?: string | null;
  /** Thank-you offer: the product offered on the thank-you page after this one; null = automatic. */
  postOfferId?: string | null;
  /** Its percent off (0–POST_OFFER_PERCENT_BOUNDS.max); null = the store's thank-you percent. */
  postOfferPercent?: number | null;
  buyWithTitle: string | null;
  upsellTitle: string | null;
  /** inactive + draft = Draft (not finished), inactive + not draft = Hidden (stopped selling) */
  isDraft: boolean;
  /** "Low stock" below this many; null = the shop default */
  lowStockAlert: number | null;
  /** most pieces of this product in one order; null = the shop default */
  maxPerOrder: number | null;
  /** take orders when out of stock */
  allowPreorder: boolean;
  /** FAQ tab: Content → FAQs (Products topic) or the questions below */
  faqSource: ProductFaqSource;
  /** the product's own questions (shown when faqSource is "custom"; kept when "default") */
  faqs: ProductFaq[];
  /** SEO: the phrase this page should rank for */
  focusKeyword: string | null;
  /** alt text of the main photo */
  imageAlt: string | null;
  /** Uploaded product videos (paths from POST admin/products/videos) with covers, at most 2. */
  videos: ProductVideo[];
  /** Bundle offers ("Sell as bundles"), by pieces; shown while bundlesEnabled is on. */
  bundles: AdminBundleInput[];
}

/** One bundle offer in the product form: prices are for all `quantity` pieces (taka). */
export interface AdminBundleInput {
  title: string;
  quantity: number;
  /** regular price, shown crossed out */
  compareAtPrice: number | null;
  /** sale price */
  price: number;
  /** buying cost */
  cost: number;
  badge: string | null;
  perPieceText: string | null;
  /** package picture (landing pages), a /uploads/ path; null = picked automatically */
  image: string | null;
  freeDelivery: boolean;
  /** selected when the product page opens */
  isDefault: boolean;
}

export interface ProductFaq {
  question: string;
  answer: string;
}

/** A product picked as a cross-sell (shown in the product form). */
export interface AdminCrossSellItem {
  id: string;
  name: string;
  price: number;
  image: string | null;
  isActive: boolean;
}

export interface AdminProductDetail extends Omit<
  AdminProductInput,
  | 'imageOrder'
  | 'removeImages'
  | 'libraryImages'
  | 'variants'
  | 'buyWithIds'
  | 'upsellIds'
  | 'checkoutOfferId'
  | 'postOfferId'
> {
  buyWith: AdminCrossSellItem[];
  upsells: AdminCrossSellItem[];
  checkoutOffer: AdminCrossSellItem | null;
  postOffer: AdminCrossSellItem | null;
  id: string;
  slug: string;
  sku: string;
  soldCount: number;
  stock: number;
  images: { id: string; path: string }[];
  variants: (AdminVariantInput & { id: string })[];
}

export interface AdminProductSuggestions {
  brands: string[];
  types: string[];
  tags: string[];
  /** Suggested product code for a new product. */
  nextSku: string;
}
