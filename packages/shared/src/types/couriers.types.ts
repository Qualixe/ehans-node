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

export type CourierName = 'steadfast' | 'pathao';

export interface CourierSettingsView {
  steadfast: SteadfastSettingsView;
  pathao: PathaoSettingsView;
  /** picked first when sending orders; null = the first one connected */
  defaultCourier: CourierName | null;
  /** book confirmed orders with the default courier straight away (Steadfast only: Pathao needs an area) */
  autoSend: boolean;
}

export interface CourierPreferencesInput {
  defaultCourier: CourierName | null;
  autoSend: boolean;
}

/** Settings → Couriers: the BD Courier fraud-check key (falls back to BDCOURIER_API_KEY). */
export interface BdCourierKeyView {
  apiKeyHint: string | null;
  complete: boolean;
  fromEnv: boolean;
}
