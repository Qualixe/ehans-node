import type { OrderStatusName } from './admin.types.js';
import type { CategoryAmount, MoneyAccount } from './accounts.types.js';
import type { PanelKpis } from './order-panel.types.js';

/**
 * Dashboard and Reports (from the order-panel demo). Money is integer taka.
 *
 * Profit per order ("realised"): delivered = order total − product cost − courier charge − 1% COD fee;
 * partly delivered = the collected share; returned = advance − courier charge × 1.5 (delivery + return);
 * other statuses have no profit yet. The courier charge is the one the courier booked, else the
 * delivery fee the customer was charged. Product cost is the variant's "cost per item".
 */

/** One day of the profit statement (Dhaka calendar day, "2026-11-24"). */
export interface ProfitDay {
  day: string;
  delivered: number;
  returned: number;
  /** delivered sales incl. delivery charge, plus advances kept on returns */
  revenue: number;
  productCost: number;
  courier: number;
  returnLoss: number;
  /** Accounts: "Ads & marketing" expenses dated that day */
  ads: number;
  /** Accounts: other profit-and-loss expenses that day, less other income */
  expenses: number;
  profit: number;
}

/** Dashboard date ranges (demo DASH_P); "custom" uses from / to. Days are Dhaka days. */
export const DASHBOARD_PRESETS = [
  'today',
  'yesterday',
  '7d',
  '30d',
  'thismonth',
  'lastmonth',
  '6m',
  'custom',
] as const;
export type DashboardPreset = (typeof DASHBOARD_PRESETS)[number];
export const DASHBOARD_PRESET_LABELS: Record<DashboardPreset, string> = {
  today: 'Today',
  yesterday: 'Yesterday',
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  thismonth: 'This month',
  lastmonth: 'Last month',
  '6m': 'Last 6 months',
  custom: 'Custom',
};

/** One number now and the same number for the period just before (same length). */
export interface DashboardDelta {
  now: number | null;
  prev: number | null;
}

/** A staff member in the monthly race / top performer (credits come from order activity). */
export interface DashboardRacer {
  id: string;
  name: string;
  /** profile photo (My account); null = the cartoon face */
  avatar: string | null;
  /** orders this person moved to Ready for delivery (the ranking) */
  ready: number;
  confirmed: number;
  cancelled: number;
  fake: number;
  /** cancelled ÷ (confirmed + cancelled + fake), whole percent */
  cancelRate: number;
  /** rank up to yesterday (race only), null = no rank then */
  prevRank: number | null;
}

export interface DashboardOverview {
  range: {
    preset: DashboardPreset;
    /** first and last Dhaka day (YYYY-MM-DD) */
    from: string;
    to: string;
    today: string;
    days: number;
  };
  /** orders placed today and their value (cancelled / fake left out of the value) */
  today: { orders: number; value: number };
  kpis: {
    /** orders placed */
    orders: DashboardDelta;
    /** realised sales (delivered / partial / returned advance) */
    sales: DashboardDelta;
    /** realised profit − ads − expenses + other income */
    profit: DashboardDelta;
    /** sales ÷ delivered orders */
    aov: DashboardDelta;
    /** decided orders that weren't cancelled or fake, percent */
    confirmRate: DashboardDelta;
    /** delivered ÷ (delivered + returned), percent */
    success: DashboardDelta;
    /** profit ÷ sales, percent */
    margin: DashboardDelta;
  };
  lifetimeSales: number;
  /** each day of the range, oldest first */
  days: { day: string; orders: number; delivered: number; sales: number; profit: number }[];
  /** yesterday (always, whatever the range) */
  yesterday: { day: string; orders: number; sales: number };
  /** open orders right now, and what stopped in the range */
  flow: {
    open: {
      key: 'pending' | 'confirmed' | 'follow_up' | 'ready' | 'shipped';
      count: number;
      value: number;
    }[];
    stopped: { key: 'cancelled' | 'blocked' | 'fake'; count: number; value: number }[];
    incomplete: { total: number; recovered: number };
  };
  /** orders placed per Dhaka hour of the day (0–23) in the range */
  hours: number[];
  /** active products at or below the low-stock level */
  lowStock: { id: string; name: string; image: string | null; stock: number }[];
  lowStockLevel: number;
  /** this calendar month, best first */
  race: { daysLeft: number; rows: DashboardRacer[] };
  /** last calendar month (or the last 30 days when last month had no activity), best first */
  topPerformer: { label: string; rows: DashboardRacer[] };
  /** sold products in the range by value */
  topProducts: {
    productId: string;
    name: string;
    image: string | null;
    quantity: number;
    value: number;
  }[];
  /** orders placed in the range by delivery zone, and the busiest districts */
  zones: { inside: number; outside: number; districts: { name: string; count: number }[] };
  /** orders placed in the range per source ("Recovered" = from an incomplete checkout) */
  sources: { source: string; count: number }[];
  /** sold lines in the range whose product has no cost set: profit counts them at ৳0 cost */
  missingCost: number;
}

/** Longest custom range, in days. */
export const REPORT_MAX_RANGE_DAYS = 366;

/** Sales report ranges (demo REP_PRESETS; days are Dhaka days, "custom" uses from / to). */
export const REPORT_PRESETS = [
  'today',
  'yesterday',
  '7d',
  '30d',
  'thismonth',
  'lastmonth',
  'custom',
] as const satisfies readonly DashboardPreset[];
export type ReportPreset = (typeof REPORT_PRESETS)[number];

/** A group of orders: how many and their product value (subtotal, before coupon/delivery). */
export interface ReportBucket {
  count: number;
  value: number;
}

/**
 * Sales report (client's final demo pageReports): orders received → cancelled / fake / not
 * confirmed → confirmed → returned → sold → discount → sales → buying cost → profit, then the
 * delivery charge balance, ads and other costs → final profit. Product value only; delivery is
 * counted separately.
 */
export interface SalesReport {
  range: { preset: ReportPreset; from: string; to: string; today: string; days: number };
  received: ReportBucket;
  cancelled: ReportBucket;
  fake: ReportBucket;
  /** pending, call not received, follow up */
  notConfirmed: ReportBucket;
  confirmed: ReportBucket;
  returned: ReportBucket;
  /** confirmed and not returned */
  sold: ReportBucket;
  /** sold orders still with us or the courier (confirmed, ready, shipped) */
  onTheWay: ReportBucket;
  /** coupon + bundle discount on sold orders, and on how many of them */
  discount: number;
  discountOrders: number;
  /** sold value − discount */
  sales: number;
  /** cost per item × quantity on sold orders */
  buyingCost: number;
  /** sales − buying cost */
  profit: number;
  /** profit of delivered / partial orders */
  sureProfit: number;
  /** profit of sold orders still on the way */
  expectedProfit: number;
  /** parcels booked with a courier, by zone */
  delivery: {
    inside: { parcels: number; returned: number; collected: number; paid: number };
    outside: { parcels: number; returned: number; collected: number; paid: number };
  };
  /** recorded in Accounts for the range */
  accounts: { ads: number; otherCosts: number };
  units: number;
  /** orders in the range whose phone has ordered more than once */
  repeatOrders: number;
  sources: { source: string; count: number; value: number }[];
  products: {
    productId: string;
    name: string;
    image: string | null;
    orders: number;
    units: number;
    revenue: number;
    buyingCost: number;
    returns: number;
  }[];
  /** newest day first, days with orders only */
  days: {
    day: string;
    orders: number;
    value: number;
    confirmed: number;
    cancelled: number;
    sales: number;
    profit: number;
  }[];
  team: {
    id: string;
    name: string;
    avatar: string | null;
    confirmed: number;
    ready: number;
    cancelled: number;
    fake: number;
  }[];
  /** sold lines whose product has no cost set (counted at ৳0) */
  missingCost: number;
}

// ---------------------------------------------------------------- Profit & cash flow

/** Accounts → Profit & cash flow periods (demo: Today, Last 7 days, Last 30 days). */
export const CASH_FLOW_DAYS = [1, 7, 30] as const;
export type CashFlowDays = (typeof CASH_FLOW_DAYS)[number];

/** A product's price, cost per item (first variant) and stock. */
export interface ProductEconomics {
  id: string;
  name: string;
  image: string | null;
  price: number;
  /** null = no cost per item set */
  cost: number | null;
  stock: number;
}

export interface CashFlowPage {
  days: CashFlowDays;
  /** one row per Dhaka day, oldest first */
  rows: ProfitDay[];
  accounts: MoneyAccount[];
  /** COD on parcels still with couriers */
  inTransit: number;
  /** delivered parcels the couriers haven't paid out (net of fees) */
  payoutPending: number;
  /** stock left × cost per item */
  stockValue: number;
  /** money recorded in Accounts in the period (transfers excluded) */
  cashIn: CategoryAmount[];
  cashOut: CategoryAmount[];
  /** active products with the units sold in orders placed in the period (not cancelled/returned/fake) */
  products: (ProductEconomics & { units: number })[];
  missingCost: number;
}
