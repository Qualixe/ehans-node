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
  /** Browser-tab icon, served through /brand/icon. */
  favicon: string;
}

/** Branding defaults: the files the shop launched with (bundled in the frontend). */
export const DEFAULT_LOGO = '/assets/live/brand/ehans-mart-logo.webp';
export const DEFAULT_FAVICON = '/assets/images/fav.png';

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
  favicon: DEFAULT_FAVICON,
};

export const publicStoreSettings = ({ aovTarget, ...rest }: StoreSettings): PublicStoreSettings => {
  void aovTarget;
  return rest;
};
