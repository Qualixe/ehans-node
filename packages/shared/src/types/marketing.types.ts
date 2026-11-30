/** Growth → Marketing (order-panel demo pageMarketing). Money is whole taka. */

/** Who an SMS campaign goes to. */
export const SMS_AUDIENCES = ['all', 'delivered', 'incomplete', 'returning'] as const;
export type SmsAudience = (typeof SMS_AUDIENCES)[number];
export const SMS_AUDIENCE_LABELS: Record<SmsAudience, string> = {
  all: 'All customers',
  delivered: 'Delivered customers',
  incomplete: 'Incomplete checkouts',
  returning: 'Returning customers',
};
/** Rough price per SMS part for the estimate (the gateway's own rate applies). */
export const SMS_PART_PRICE = 0.35;

export interface AdCampaignInput {
  name: string;
  landingPageId: string | null;
  isActive: boolean;
  dailyBudget: number;
  /** last 7 days, typed from Ads Manager */
  spend: number;
  clicks: number;
  /** used when no landing page is linked */
  orders: number;
}

export interface AdCampaignDto extends AdCampaignInput {
  id: string;
  landingSlug: string | null;
  /** true: `orders` was counted from the landing page (last 7 days) */
  ordersCounted: boolean;
  updatedAt: string;
}

export interface SmsCampaignRow {
  id: string;
  audience: SmsAudience;
  message: string;
  total: number;
  sent: number;
  failed: number;
  state: 'sending' | 'done' | 'stopped';
  error: string | null;
  createdByName: string | null;
  createdAt: string;
}

export interface MarketingOverview {
  kpis: {
    /** "Ads & marketing" expenses recorded in Accounts, last 7 days */
    adSpend: number;
    /** orders of the last 7 days from Facebook, Google, Instagram, TikTok and landing pages */
    adOrders: number;
    /** their order value (not cancelled, returned or fake) */
    adValue: number;
    facebookPixelSet: boolean;
  };
  campaigns: AdCampaignDto[];
  landingPages: { id: string; title: string; slug: string }[];
  audiences: Record<SmsAudience, number>;
  smsReady: boolean;
  smsHistory: SmsCampaignRow[];
  /** incomplete checkouts not contacted yet */
  notContacted: number;
}
