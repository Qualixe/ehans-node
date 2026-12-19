/**
 * Settings → Store settings: the shop's contact details, online ordering switch and delivery
 * charges. Saved in app_settings ("store"); the defaults are the values the shop launched with.
 */

export type StoreStatus = 'live' | 'paused';

export interface StoreSettings {
  name: string;
  /** Shown and dialled as is, e.g. "+8801841650668". */
  phone: string;
  /** International digits for wa.me links, e.g. "8801841650668". */
  whatsapp: string;
  email: string;
  address: string;
  /** "paused": the storefront takes no online orders (customers are asked to call). */
  status: StoreStatus;
  /** Delivery charge (taka) for districts in each zone. */
  deliveryInsideDhaka: number;
  deliveryOutsideDhaka: number;
  /** Average order value target on the dashboard (taka). */
  aovTarget: number;
  /** Settings → Branding: header/footer/sign-in logo (an /uploads/branding/… path or the bundled one). */
  logo: string;
  /**
   * PNG copy of the logo for emails (email apps don't show SVG or WebP), made by the browser when
   * an SVG / WebP logo is uploaded. Empty = the logo itself when it is PNG / JPG, else the bundled PNG.
   */
  emailLogo: string;
  /** Browser-tab icon, served through /brand/icon. */
  favicon: string;
  /** Product page "Buy it now": true = the quick checkout popup, false = add to cart and open /checkout. */
  quickBuy: boolean;
  /** Show the "Buy it now" button on product pages. */
  buyNowButton: boolean;
  /** The line under the checkout's order bump ("" = DEFAULT_BUMP_NOTE). */
  bumpNote: string;
}

/** Branding defaults: the files the shop launched with (bundled in the frontend). */
export const DEFAULT_LOGO = '/assets/live/brand/ehans-mart-logo.webp';
export const DEFAULT_FAVICON = '/assets/images/fav.png';
/** PNG copy of DEFAULT_LOGO for emails. */
export const DEFAULT_EMAIL_LOGO = '/assets/live/brand/ehans-mart-logo.png';

/** What the storefront may read (no internal targets). */
export type PublicStoreSettings = Omit<StoreSettings, 'aovTarget'>;

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  name: 'Ehans Mart',
  phone: '+8801841650668',
  whatsapp: '8801841650668',
  email: 'info@ehansmart.com',
  address: 'Kaunia, Rangpur 5400, Bangladesh',
  status: 'live',
  deliveryInsideDhaka: 80,
  deliveryOutsideDhaka: 130,
  aovTarget: 1500,
  logo: DEFAULT_LOGO,
  emailLogo: '',
  favicon: DEFAULT_FAVICON,
  quickBuy: true,
  buyNowButton: true,
  bumpNote: '',
};

export const publicStoreSettings = ({ aovTarget, ...rest }: StoreSettings): PublicStoreSettings => {
  void aovTarget;
  return rest;
};

/**
 * Order-panel settings (admin only, never public): the bKash/Nagad number and WhatsApp message
 * used to ask risky customers for the delivery charge in advance, and the team's own quick notes
 * shown first in the note popup.
 */
export interface PanelSettings {
  /** bKash / Nagad personal number customers send the advance to ("" = not set). */
  payNumber: string;
  /** WhatsApp message; placeholders {name} {order} {amount} {due} {number}. */
  advanceMessage: string;
  /** One quick note per entry. */
  quickNotes: string[];
  /** Printed at the bottom of every invoice ("" = the default thank-you line). */
  invoiceNote: string;
}

export const DEFAULT_ADVANCE_MESSAGE =
  'আসসালামু আলাইকুম {name},\nআপনার অর্ডার #{order} কনফার্ম করতে ডেলিভারি চার্জ {amount} টাকা অগ্রিম পাঠান। বাকি {due} টাকা পণ্য হাতে পেয়ে দেবেন।\n\nবিকাশ/নগদ (Send Money): {number}\n\nপাঠিয়ে শেষ ৪ ডিজিট বা স্ক্রিনশট দিন। ধন্যবাদ, Ehans Mart';

export const DEFAULT_PANEL_SETTINGS: PanelSettings = {
  payNumber: '',
  advanceMessage: DEFAULT_ADVANCE_MESSAGE,
  quickNotes: [],
  invoiceNote: '',
};

/** The advance-request message for one order (placeholders filled in). */
export function advanceMessage(
  settings: PanelSettings,
  order: { customerName: string; number: string; delivery: number; total: number },
): string {
  const template = settings.advanceMessage.trim()
    ? settings.advanceMessage
    : DEFAULT_ADVANCE_MESSAGE;
  return template
    .replace(/\{name\}/g, order.customerName)
    .replace(/\{order\}/g, order.number)
    .replace(/\{amount\}/g, String(order.delivery))
    .replace(/\{due\}/g, String(Math.max(0, order.total - order.delivery)))
    .replace(/\{number\}/g, settings.payNumber || '—');
}
