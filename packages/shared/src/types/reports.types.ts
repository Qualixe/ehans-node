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

export interface DashboardAlert {
  kind: 'dup' | 'blocked' | 'stock';
  text: string;
  /** order to open (dup / blocked) */
  number?: string;
}

export interface DashboardOverview {
  kpis: PanelKpis;
  finance: {
    /** net: order profit − ads − expenses + other income */
    profit7: number;
    revenue7: number;
    /** Accounts: ads & marketing spend, last 7 days */
    ads7: number;
    /** money with couriers: COD on parcels in transit + delivered COD not paid out yet (after fees) */
    withCouriers: number;
    readyForPayout: number;
    /** pending orders whose number was never fraud-checked */
    unchecked: number;
  };
  /** last 7 days, oldest first: orders placed that day and how many of them are delivered */
  days: { day: string; orders: number; delivered: number }[];
  attention: DashboardAlert[];
  /** last 30 days */
  statuses: { status: OrderStatusName; count: number }[];
  team: {
    id: string | null;
    name: string;
    handled: number;
    confirmed: number;
    cancelled: number;
  }[];
  bestSellers: { productId: string; name: string; image: string | null; quantity: number }[];
  /** sold lines (last 30 days) whose product has no cost set: profit counts them at ৳0 cost */
  missingCost: number;
}

export const REPORT_TABS = {
  daily: 'Daily P&L',
  products: 'Products',
  district: 'Districts',
  source: 'Order sources',
  courier: 'Couriers',
  team: 'Teams',
  status: 'Status',
} as const;
export type ReportTab = keyof typeof REPORT_TABS;

/** Today, then days back from today (custom ranges use `from` / `to`). */
export const REPORT_PERIODS = [1, 7, 30, 90, 365] as const;
/** Longest custom range, in days. */
export const REPORT_MAX_RANGE_DAYS = 366;
export type ReportPeriod = (typeof REPORT_PERIODS)[number];

export type ReportColumnKind = 'text' | 'int' | 'money' | 'pct';
export interface ReportColumn {
  label: string;
  kind: ReportColumnKind;
}

export interface ReportPage {
  tab: ReportTab;
  /** null = a custom range */
  days: ReportPeriod | null;
  /** first and last Dhaka day covered (YYYY-MM-DD) */
  from: string;
  to: string;
  /** today in Dhaka (the latest day a range can reach) */
  today: string;
  summary: { sales: number; delivered: number; profit: number; returned: number };
  head: ReportColumn[];
  /** values match `head` kinds: text = string, the rest = numbers (pct = whole percent, null = —) */
  rows: (string | number | null)[][];
  note: string | null;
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
