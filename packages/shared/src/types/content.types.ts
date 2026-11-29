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

// ---------------------------------------------------------------- FAQs

/** The FAQ page's tabs, in order. */
export const FAQ_CATEGORIES = {
  order: 'Orders',
  delivery: 'Delivery',
  payment: 'Payment',
  return: 'Return & Exchange',
  product: 'Products',
} as const;
export type FaqCategory = keyof typeof FAQ_CATEGORIES;
export const FAQ_CATEGORY_KEYS = Object.keys(FAQ_CATEGORIES) as FaqCategory[];

/**
 * Answers are plain text (blank line = new paragraph). These words are replaced with the store
 * settings when the page is shown, so answers stay right when the settings change.
 */
export const FAQ_PLACEHOLDERS = {
  '{phone}': 'Store phone',
  '{email}': 'Store email',
  '{delivery_inside}': 'Delivery charge inside Dhaka',
  '{delivery_outside}': 'Delivery charge outside Dhaka',
} as const;

export interface FaqInput {
  category: FaqCategory;
  question: string;
  answer: string;
  isActive: boolean;
}

export interface AdminFaq extends FaqInput {
  id: string;
  position: number;
}

export interface PublicFaq {
  id: string;
  category: FaqCategory;
  question: string;
  answer: string;
}
