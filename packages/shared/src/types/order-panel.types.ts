import type { MetaPurchaseTrigger } from './tracking.types.js';
import type { CourierChoice } from './couriers.types.js';
import type { AdminPage, OrderStatusName } from './admin.types.js';
import type { FraudCheckDto } from './admin-orders.types.js';
import type { CustomerHistory } from './legacy-customers.types.js';

// ---------------------------------------------------------------- order panel (orders, incomplete, manual orders)

/** Where an order came from. */
export const ORDER_SOURCES = [
  'Website',
  'Landing page',
  'Facebook',
  'Google',
  'Instagram',
  'TikTok',
  'WP SMS',
  'WP Call',
  'Phone call',
  'IP call',
  'Night shift',
  // older orders (no longer offered on Manual orders)
  'WhatsApp',
  'POS',
] as const;
export type OrderSource = (typeof ORDER_SOURCES)[number];
/** Sources a staff member types in by hand ("Manual · Call"). */
export const MANUAL_SOURCES: readonly OrderSource[] = [
  'WP SMS',
  'WP Call',
  'Phone call',
  'IP call',
  'Night shift',
  'WhatsApp',
  'POS',
];
/** Manual orders → "Order from" tiles, in the client's order (counted per month on the dashboard). */
export const ORDER_FROM_SOURCES: readonly OrderSource[] = [
  'WP SMS',
  'WP Call',
  'Facebook',
  'Instagram',
  'TikTok',
  'Phone call',
  'IP call',
  'Night shift',
];

export const ORDER_PAYMENTS = [
  'Cash on delivery',
  'bKash advance + COD',
  'Nagad advance + COD',
  'Full paid (bKash)',
] as const;
export type OrderPayment = (typeof ORDER_PAYMENTS)[number];

/** Open orders with the same phone or IP inside this window are duplicates. */
export const DUPLICATE_WINDOW_HOURS = 72;

export const PANEL_DATE_RANGES = {
  all: 'All dates',
  today: 'Today',
  yesterday: 'Yesterday',
  '7d': 'Last 7 days',
  '15d': 'Last 15 days',
  '30d': 'Last 30 days',
  custom: 'Custom range…',
} as const;
export type PanelDateRange = keyof typeof PANEL_DATE_RANGES;

export type PanelTab = OrderStatusName | 'all' | 'dup' | 'blocked' | 'unprinted';
/** every tab, in order (the statuses as `ORDER_STATUSES`; spelled out: this file imports types only) */
export const PANEL_TABS: readonly PanelTab[] = [
  'all',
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
  'dup',
  'blocked',
  'unprinted',
];
/** "Not printed": booked with a courier, still Ready / Shipped, slip not printed yet. */
export const UNPRINTED_STATUSES: readonly OrderStatusName[] = ['ready', 'shipped'];

export interface PanelFilters {
  tab?: PanelTab;
  date?: PanelDateRange;
  /** YYYY-MM-DD, with date=custom */
  from?: string;
  to?: string;
  /** staff id, 'none' (unassigned) or empty for all */
  assignee?: string;
  /** courier service id, 'none' (not sent) or empty for all */
  courier?: string;
  /** an OrderSource, 'manual', 'recovered' or empty for all */
  source?: string;
  /** order number, name, phone, address, district, IP, CN or product name */
  q?: string;
}

export interface PanelStaff {
  id: string;
  name: string;
  /** profile photo (My account); null = the cartoon face */
  avatar: string | null;
}

export interface PanelOrderRow {
  id: string;
  number: string;
  status: OrderStatusName;
  createdAt: string;
  updatedAt: string;
  source: string;
  /** Typed in by staff (POS / phone / WhatsApp, or the "Manual order" form). */
  manual: boolean;
  /** Staff who created a manual order */
  createdBy: string | null;
  ipAddress: string | null;
  /** Recovered from an incomplete checkout */
  recovered: boolean;
  customerName: string;
  phone: string;
  altPhone: string | null;
  address: string;
  district: string;
  insideDhaka: boolean;
  customerNote: string | null;
  items: {
    productId: string | null;
    variantId: string | null;
    name: string;
    variantTitle: string | null;
    /** Bundle & Save offer the line was priced at (null = none, or an older order) */
    bundleTitle?: string | null;
    image: string | null;
    unitPrice: number;
    quantity: number;
    /** the line after its bundle discount (below unitPrice × quantity for Bundle & Save lines) */
    lineTotal?: number;
  }[];
  subtotal: number;
  delivery: number;
  discount: number;
  advance: number;
  total: number;
  /** Cash to collect = total - advance */
  due: number;
  payment: string;
  /** online payments (bKash): pending / paid / failed …; null for cash on delivery */
  paymentStatus: string | null;
  /** TrxID: from the gateway (bKash / Nagad / SSLCommerz) or typed by the shopper (Send Money) */
  paymentReference: string | null;
  /** wallet number the money came from, when the gateway reports it */
  paymentAccount: string | null;
  /** taka asked online (whole total, a plan share, or the risky-number advance) */
  onlineAmount: number | null;
  assignedTo: PanelStaff | null;
  /** Who moved it to its current step ("Confirmed by Rakib, 2 h ago"); null = not handled yet. */
  /** avatar = their profile photo (null = the cartoon face) */
  handledBy: { name: string; avatar: string | null; at: string; text: string } | null;
  courier: {
    service: string;
    name: string;
    consignmentId: string | null;
    trackingCode: string | null;
    status: string | null;
    /** when its slip / invoice was printed; null = waiting in "Not printed" */
    printedAt: string | null;
  } | null;
  notes: {
    count: number;
    last: { body: string; author: string; at: string } | null;
    authors: string[];
  };
  /** Other open orders with the same phone or IP within the duplicate window. */
  duplicates: string[];
  blocked: boolean;
  /** When Purchase went to Facebook (Conversions API); null = not sent */
  metaPurchaseSentAt: string | null;
  /** who sent it: a staff name, null = sent automatically; the whole field null = not recorded */
  metaPurchaseBy: { name: string | null } | null;
  /** earlier orders of this number (here + old website), for the New / Returning badge */
  history?: CustomerHistory;
}

export interface PanelKpis {
  todayOrders: number;
  todayValue: number;
  waiting: number;
  noAnswer: number;
  followUp: number;
  shipped: number;
  codToCollect: number;
  deliverySuccess: number;
  delivered: number;
  returned: number;
  salesValue: number;
  duplicates: number;
}

export interface PanelOrdersPage extends AdminPage<PanelOrderRow> {
  /** Counts per tab inside the chosen date range. */
  tabs: Record<PanelTab, number>;
  kpis: PanelKpis;
  /** Orders matching the filters and their sales value (not cancelled/returned/fake). */
  summary: { count: number; value: number };
  allOrders: number;
  staff: PanelStaff[];
  /** each courier with its keys state and booking defaults (weight, rider note) */
  couriers: CourierChoice[];
  fraudChecks: Record<string, FraudCheckDto>;
  fraudEnabled: boolean;
  /** the fraud checker is switched off (no lookups; the column says so) */
  fraudOff: boolean;
  /** Marketing → Tracking "Send Purchase to Meta" timing; null = Conversions API off (no Facebook column) */
  metaPurchase: MetaPurchaseTrigger | null;
}

/** The edit / new order form (also used by "Make order" from an incomplete checkout). */
export interface PanelOrderInput {
  customerName: string;
  phone: string;
  altPhone?: string | null;
  address: string;
  /** district key */
  district: string;
  status: OrderStatusName;
  assignedToId?: string | null;
  source: string;
  payment: string;
  items: {
    productId: string;
    variantId?: string | null;
    unitPrice: number;
    quantity: number;
    /** sold as the product's Bundle & Save offer: catalog price less the bundle discount (POS) */
    bundle?: boolean;
  }[];
  delivery: number;
  discount: number;
  advance: number;
  note?: string | null;
  /** Incomplete checkout this order recovers */
  recoveredFromId?: string | null;
}

export interface PanelOrderDetail extends PanelOrderRow {
  districtKey: string | null;
  events: { text: string; at: string }[];
  noteList: { body: string; author: string; at: string }[];
  previousOrders: {
    number: string;
    createdAt: string;
    status: OrderStatusName;
    total: number;
    items: string;
    courier: string | null;
  }[];
  /** Same IP used by these customer names (fraud report) */
  ipNames: string[];
}

/** Most phone numbers / IPs one block-list import may add. */
export const BLOCK_IMPORT_MAX = 5000;

/**
 * One typed or imported block-list value → its kind and stored form (phone = 01XXXXXXXXX,
 * +88 / 88 dropped), or null when it is neither a BD mobile number nor an IP address.
 */
export function parseBlockValue(raw: string): { kind: 'phone' | 'ip'; value: string } | null {
  const v = raw
    .trim()
    .replace(/^["']|["']$/g, '')
    .trim();
  if (!v) return null;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(v))
    return v.split('.').every((n) => Number(n) <= 255) ? { kind: 'ip', value: v } : null;
  // IPv6: hex groups with at least two colons
  if (/^[0-9a-f:]{3,45}$/i.test(v) && (v.match(/:/g)?.length ?? 0) >= 2)
    return { kind: 'ip', value: v.toLowerCase() };
  const digits = v.replace(/[\s\-()+]/g, '');
  if (!/^\d+$/.test(digits)) return null;
  const phone = digits.replace(/^(?:00)?88(?=01)/, '').replace(/^1(?=\d{9}$)/, '01');
  return /^01[3-9]\d{8}$/.test(phone) ? { kind: 'phone', value: phone } : null;
}

export interface BlockImportResult {
  added: number;
  alreadyBlocked: number;
  invalid: number;
  /** the first few values that were neither a number nor an IP */
  invalidSample: string[];
}

export interface BlockedContactDto {
  id: string;
  kind: 'phone' | 'ip';
  value: string;
  reason: string | null;
  createdBy: string | null;
  createdAt: string;
}

/** What the order forms show under the phone field. */
export interface CustomerHint {
  blocked: { reason: string | null } | null;
  previous: number;
  /** orders this number had on the old website (Customers → Import old customers) */
  oldSite?: number;
  openOrders: string[];
}

// ---------------------------------------------------------------- incomplete checkouts

export type IncompleteState = 'new' | 'called' | 'recovered';

export interface IncompleteItem {
  productId: string;
  variantId: string | null;
  name: string;
  variantTitle: string | null;
  quantity: number;
  unitPrice: number;
  image?: string | null;
}

/** Sent by the storefront while the shopper fills Buy now / checkout. */
export interface IncompleteCapture {
  sessionKey: string;
  phone: string;
  name?: string | null;
  address?: string | null;
  district?: string | null;
  items: { productId: string; variantId?: string | null; quantity: number }[];
  step: string;
}

export interface IncompleteRow {
  id: string;
  createdAt: string;
  phone: string;
  name: string | null;
  /** Name from an earlier order, when they didn't type one */
  pastName: string | null;
  pastOrders: number;
  address: string | null;
  district: string | null;
  items: IncompleteItem[];
  value: number;
  step: string;
  state: IncompleteState;
  handledBy: { name: string; avatar: string | null; at: string } | null;
  orderNumber: string | null;
}

export interface IncompletePage {
  items: IncompleteRow[];
  counts: Record<IncompleteState | 'all', number>;
  kpis: {
    total: number;
    cartValue: number;
    notContacted: number;
    recovered: number;
    recoveredValue: number;
    atStake: number;
  };
}

// ---------------------------------------------------------------- manual orders (POS)

export interface ManualSummaryTile {
  range: 'today' | 'yesterday' | '7d' | '15d' | '30d';
  label: string;
  orders: number;
  value: number;
}

/** A staff member who has an order open right now (order popup or order page). */
export interface OrderViewer {
  adminId: string;
  name: string;
  avatar: string | null;
  /** When they opened it (ISO). */
  since: string;
}

/** Orders open right now: order number → who has it open. */
export type OrdersBeingViewed = Record<string, OrderViewer[]>;

/** An order in the trash (order panel → Trash): restorable until deleted forever. */
export interface TrashedOrderRow {
  number: string;
  customerName: string;
  phone: string;
  /** status when it was trashed */
  status: OrderStatusName;
  total: number;
  /** pieces */
  items: number;
  orderedAt: string;
  trashedAt: string;
  /** staff name */
  trashedBy: string | null;
}
