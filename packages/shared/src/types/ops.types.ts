import type { OrderStatusName } from './admin.types.js';
import type { FraudCheckDto } from './admin-orders.types.js';

// ---------------------------------------------------------------- Fraud & security

/** Order protection rules (Fraud & security). 0 turns a number rule off. */
export interface SecuritySettings {
  /** New orders whose courier success is below this % go to "Follow up" (0 = off). */
  autoHoldBelow: number;
  /** Most orders one phone number may place per day at checkout (0 = no limit). */
  maxPerDay: number;
  /** Open orders with the same phone or IP within this many hours are duplicates. */
  dupWindowHours: number;
  /** Run the BD Courier check as soon as an order arrives. */
  autoCheck: boolean;
  /** Numbers below the hold % must pay an advance online before the order is placed. */
  advanceRisky: boolean;
  /** That advance in taka (0 = the order's delivery charge). */
  advanceAmount: number;
  /** Checkout asks for a code sent by SMS to the phone number. */
  otp: boolean;
  /**
   * With `otp` off: ask for the code only when the order's products total (after bundle discounts,
   * before coupon and delivery), plus the same number's open orders, reaches this many taka
   * (0 = off). See `otpByAmount()`.
   */
  otpAbove: number;
  /** Staff must use two-step login (authenticator app). */
  twoFactorStaff: boolean;
  /** Wrong passwords in a row for one email (staff) or mobile number (customers) before it is locked. */
  loginMaxAttempts: number;
  /** How long a locked sign-in waits, in minutes (also the window the wrong tries are counted in). */
  loginLockMinutes: number;
  /** Wrong passwords from one network, across all accounts, before that network is locked (0 = off). */
  loginIpMax: number;
}

/** Highest "OTP above" amount the form and the API accept. */
export const OTP_ABOVE_MAX = 10_000_000;

/**
 * The amount rule of the checkout OTP: this order's products total plus the number's open orders
 * reaches the "OTP above" amount (always false when the rule is 0).
 */
export function otpByAmount(otpAbove: number, orderValue: number, openValue: number): boolean {
  return otpAbove > 0 && orderValue + openValue >= otpAbove;
}

/** Bounds of the sign-in limits (the form and the API use the same). */
export const LOGIN_LIMIT_BOUNDS = {
  maxAttempts: { min: 3, max: 20 },
  lockMinutes: { min: 1, max: 1440 },
  ipMax: { min: 0, max: 500 },
} as const;

export const DEFAULT_SECURITY: SecuritySettings = {
  autoHoldBelow: 0,
  maxPerDay: 0,
  dupWindowHours: 72,
  autoCheck: true,
  advanceRisky: false,
  advanceAmount: 0,
  otp: false,
  otpAbove: 10_000,
  twoFactorStaff: false,
  loginMaxAttempts: 5,
  loginLockMinutes: 15,
  loginIpMax: 30,
};

export interface LoginEventDto {
  email: string;
  name: string | null;
  /** their profile photo (null = the cartoon face) */
  avatar: string | null;
  success: boolean;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
}

export interface SecurityOverview {
  settings: SecuritySettings;
  blockedPhones: number;
  blockedIps: number;
  /** Open orders waiting to confirm whose saved courier success is below the hold rule */
  riskyOpen: number;
  failedLogins48h: number;
  logins: LoginEventDto[];
  /** the SMS gateway can send (needed by the OTP rule) */
  smsReady: boolean;
}

// ---------------------------------------------------------------- Fraud checker

export interface FraudLookup {
  phone: string;
  /** Name from their latest order */
  name: string | null;
  blocked: boolean;
  check: FraudCheckDto | null;
  enabled: boolean;
  orders: { number: string; createdAt: string; total: number; status: OrderStatusName }[];
}

export interface FraudCheckerPage {
  recent: string[];
  waiting: { number: string; customerName: string; phone: string; check: FraudCheckDto | null }[];
  enabled: boolean;
  /** switched off on the Fraud checker page (no lookups) */
  off: boolean;
}

// ---------------------------------------------------------------- Courier & COD

export interface ShipmentsPage {
  couriers: {
    id: string;
    name: string;
    inTransit: number;
    /** Cash the courier will collect on parcels still in transit */
    inTransitCod: number;
    delivered: number;
    returned: number;
  }[];
  /** Delivered parcels whose COD the courier hasn't paid us yet */
  payouts: {
    courier: string;
    name: string;
    parcels: number;
    cod: number;
    fees: number;
    net: number;
  }[];
  rows: {
    number: string;
    customerName: string;
    phone: string;
    district: string;
    courier: string;
    courierName: string;
    consignmentId: string | null;
    trackingCode: string | null;
    trackingUrl: string | null;
    courierStatus: string | null;
    sentAt: string | null;
    cod: number;
    status: OrderStatusName;
    settled: boolean;
  }[];
}

// ---------------------------------------------------------------- Team activity

export type ActivityType = 'order' | 'status' | 'courier' | 'note' | 'edit' | 'assign' | 'block';

/** Team activity periods (client's final demo TM_P). */
export const TEAM_PERIODS = ['today', 'yesterday', '7d', 'month', '3m'] as const;
export type TeamPeriod = (typeof TEAM_PERIODS)[number];
export const TEAM_PERIOD_LABELS: Record<TeamPeriod, string> = {
  today: 'Today',
  yesterday: 'Yesterday',
  '7d': 'Last 7 days',
  month: 'This month',
  '3m': 'Last 3 months',
};

/** Ranking sheet periods (printable, demo rkPeriodOpts). */
export const RANKING_PERIODS = [
  'month',
  'm1',
  '3m',
  '6m',
  'year',
  'lastyear',
  '7d',
  'today',
] as const;
export type RankingPeriod = (typeof RANKING_PERIODS)[number];
export const RANKING_PERIOD_LABELS: Record<RankingPeriod, string> = {
  month: 'Running month',
  m1: 'Last month',
  '3m': 'Last 3 months',
  '6m': 'Last 6 months',
  year: 'This year',
  lastyear: 'Last year',
  '7d': 'Last 7 days',
  today: 'Today',
};

/** One staff member's credits in a period (from order activity: who did it, on which order). */
export interface TeamAgent {
  id: string;
  name: string;
  /** profile photo (My account); null = the cartoon face */
  avatar: string | null;
  /** orders they moved to Ready for delivery: the ranking */
  ready: number;
  /** value of those orders */
  readyValue: number;
  confirmed: number;
  cancelled: number;
  fake: number;
  blocked: number;
  /** value of the orders they cancelled, marked fake or blocked */
  cancelledValue: number;
  /** (cancelled + fake) ÷ (ready + cancelled + fake), whole percent */
  cancelRate: number;
  /** everything they did in the period: status changes, notes, edits… */
  actions: number;
  /** last time they used the admin or acted on an order, any time */
  lastActive: string | null;
  /** used the admin (a signed-in session) in the last 15 minutes */
  online: boolean;
}

export interface TeamBoard {
  period: TeamPeriod;
  /** best first: most Ready, then fewer cancels */
  agents: TeamAgent[];
  /** the last three calendar months, oldest first: the winner and runner-up by Ready */
  months: {
    label: string;
    winner: { id: string; name: string; avatar: string | null; ready: number } | null;
    second: { id: string; name: string; avatar: string | null; ready: number } | null;
  }[];
  /** since each person's first action */
  lifetime: (TeamAgent & { since: string | null })[];
}

export interface RankingSheet {
  period: RankingPeriod;
  /** "November 2026", "Last 3 months (Sep – Nov 2026)"… */
  label: string;
  agents: TeamAgent[];
}
