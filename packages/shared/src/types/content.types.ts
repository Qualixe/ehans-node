import type { AdminPage } from './admin.types.js';

/**
 * Content (storefront content managed in the admin). Messages: the contact form's submissions.
 */

/** The contact form's subject choices (contact page). */
export const CONTACT_SUBJECTS = [
  'Order help',
  'Delivery',
  'Return / exchange',
  'Product question',
  'Other',
] as const;
export type ContactSubject = (typeof CONTACT_SUBJECTS)[number];

export interface ContactMessageInput {
  name: string;
  /** 01XXXXXXXXX (+88, spaces and dashes are accepted and removed) */
  phone: string;
  email: string | null;
  subject: ContactSubject;
  message: string;
}

export interface AdminContactMessage extends ContactMessageInput {
  id: string;
  read: boolean;
  archived: boolean;
  createdAt: string;
}

export type MessageFilter = 'inbox' | 'unread' | 'archived';

export interface MessagesPage extends AdminPage<AdminContactMessage> {
  counts: { inbox: number; unread: number; archived: number };
}
