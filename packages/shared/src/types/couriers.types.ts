/**
 * Settings → Couriers: the Steadfast and Pathao merchant API keys. Saved in the database (secrets
 * are never sent back, only "••••last4"); a key not entered here falls back to the server's
 * environment (STEADFAST_* / PATHAO_*), so older setups keep working.
 */

export interface SteadfastSettingsView {
  apiKeyHint: string | null;
  secretKeyHint: string | null;
  /** both keys are available (saved here or in the environment) */
  complete: boolean;
  /** the keys in use come from the server environment, not from this page */
  fromEnv: boolean;
}

export interface SteadfastSettingsInput {
  /** empty = keep */
  apiKey?: string | null;
  secretKey?: string | null;
}

export interface PathaoSettingsView {
  clientId: string;
  clientSecretHint: string | null;
  /** the Pathao merchant login email */
  username: string;
  passwordHint: string | null;
  storeId: string;
  sandbox: boolean;
  complete: boolean;
  fromEnv: boolean;
}

export interface PathaoSettingsInput {
  clientId: string;
  username: string;
  storeId: string;
  sandbox: boolean;
  /** empty = keep */
  clientSecret?: string | null;
  password?: string | null;
}

/** CarryBee merchant API (Client ID / Secret / Context from the merchant panel's API Integration). */
export interface CarrybeeSettingsView {
  clientId: string;
  clientSecretHint: string | null;
  clientContext: string;
  storeId: string;
  sandbox: boolean;
  complete: boolean;
}

export interface CarrybeeSettingsInput {
  clientId: string;
  clientContext: string;
  storeId: string;
  sandbox: boolean;
  /** empty = keep */
  clientSecret?: string | null;
}

export const COURIER_IDS = ['steadfast', 'pathao', 'carrybee'] as const;
export type CourierName = (typeof COURIER_IDS)[number];

/** Couriers that take a parcel weight (Steadfast doesn't). */
export const COURIERS_WITH_WEIGHT: readonly CourierName[] = ['pathao', 'carrybee'];

/** Per courier: what a new booking starts with (the booking form can change both). */
export interface CourierDefaults {
  /** kg, 0.1–25 */
  weightKg: number;
  /** rider note when the order has none ("" = none) */
  note: string;
}

export const DEFAULT_COURIER_DEFAULTS: CourierDefaults = { weightKg: 0.5, note: '' };

/**
 * The courier pushes delivery status here. The secret is ours: we make it, the owner pastes it
 * into the courier's merchant panel (Steadfast bearer token, Pathao / CarryBee webhook secret).
 */
export interface CourierWebhookView {
  /** null = off (every call is refused) */
  secret: string | null;
  /** last accepted call */
  lastAt: string | null;
}

export interface CourierSettingsView {
  steadfast: SteadfastSettingsView;
  pathao: PathaoSettingsView;
  carrybee: CarrybeeSettingsView;
  defaults: Record<CourierName, CourierDefaults>;
  webhooks: Record<CourierName, CourierWebhookView>;
  /** picked first when sending orders; null = the first one connected */
  defaultCourier: CourierName | null;
  /** book confirmed orders with the default courier straight away (Steadfast only: Pathao needs an area) */
  autoSend: boolean;
}

export interface CourierPreferencesInput {
  defaultCourier: CourierName | null;
  autoSend: boolean;
}

/** Where the fraud check reads a customer's delivery record. */
export const FRAUD_SOURCES = ['bdcourier', 'steadfast', 'pathao'] as const;
export type FraudSource = (typeof FRAUD_SOURCES)[number];

/** Settings → Couriers: the BD Courier fraud-check key (falls back to BDCOURIER_API_KEY). */
export interface BdCourierKeyView {
  /** the fraud checker's on/off switch: off = no lookups anywhere (orders, checkout rules, page) */
  on: boolean;
  apiKeyHint: string | null;
  complete: boolean;
  fromEnv: boolean;
  /** the source every fraud check uses */
  source: FraudSource;
  /** each source and whether it can be used (BD Courier key / the courier's merchant keys) */
  sources: { id: FraudSource; name: string; ready: boolean }[];
}

/** Booking form choices: each courier with its keys state and booking defaults. */
export interface CourierChoice {
  id: CourierName;
  name: string;
  ready: boolean;
  weightKg: number;
  note: string;
}
