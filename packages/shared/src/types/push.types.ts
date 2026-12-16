/**
 * Push notifications for the admin app (Firebase Cloud Messaging). The owner pastes the Firebase
 * service account key in Settings → Push notifications; each signed-in phone registers its token.
 */

/** What a push is about (the app picks the notification channel and icon from it). */
export const PUSH_KINDS = ['order', 'payment', 'message', 'review', 'comment', 'test'] as const;
export type PushKind = (typeof PUSH_KINDS)[number];

/** Most devices (app installs) one admin keeps; the oldest are dropped. */
export const PUSH_MAX_DEVICES = 10;

/** Settings → Push notifications. The private key is never sent back. */
export interface PushSettingsView {
  configured: boolean;
  projectId: string | null;
  clientEmail: string | null;
  /** phones registered across all staff */
  devices: number;
}

/** PUT admin/push/settings: the service account JSON file's text. */
export interface PushSettingsInput {
  serviceAccount: string;
}

/** POST admin/push/test: sent to the signed-in admin's own phones. */
export interface PushTestResult {
  devices: number;
  sent: number;
  error: string | null;
}
