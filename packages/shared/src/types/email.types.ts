/** Settings → Email: the store's mailbox (SMTP) that sends notification emails to the team. */

/** `ssl` = encrypted from the start (port 465), `starttls` = upgraded after connecting (port 587). */
export const EMAIL_SECURITY = ['ssl', 'starttls'] as const;
export type EmailSecurity = (typeof EMAIL_SECURITY)[number];

export const EMAIL_SECURITY_LABELS: Record<EmailSecurity, string> = {
  ssl: 'SSL/TLS (port 465)',
  starttls: 'STARTTLS (port 587)',
};

/** Most recipients one notification goes to. */
export const EMAIL_MAX_RECIPIENTS = 5;

/** Input limits (the API checks them again). */
export const EMAIL_LIMITS = { host: 253, username: 254, password: 300, fromName: 80 } as const;

/** What the admin screen sends; an empty password keeps the saved one. */
export interface EmailSettingsInput {
  host: string;
  port: number;
  security: EmailSecurity;
  username: string;
  password?: string;
  /** the address emails come from (usually the same mailbox as the username) */
  fromEmail: string;
  /** shown as the sender's name; empty = the store name */
  fromName: string;
  /** who receives the notifications */
  recipients: string[];
  /** email every new contact page message */
  contactMessages: boolean;
}

/** What the admin screen gets back: the password only as ••••last4. */
export interface EmailSettingsView extends Omit<EmailSettingsInput, 'password'> {
  passwordHint: string | null;
  /** host, username, password, sender and at least one recipient are set */
  complete: boolean;
  /** the last email this server tried to send (since it started) */
  last: { ok: boolean; at: string; error: string | null } | null;
}
