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
 * Store details that FAQ answers and pages may contain as placeholders; they are filled from
 * Settings → Store settings when the page is shown, so the text stays right when settings change.
 */
export const STORE_PLACEHOLDERS = {
  '{store_name}': 'Store name',
  '{phone}': 'Store phone',
  '{email}': 'Store email',
  '{delivery_inside}': 'Delivery charge inside Dhaka',
  '{delivery_outside}': 'Delivery charge outside Dhaka',
} as const;

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Fills STORE_PLACEHOLDERS in a text (or, with html: true, in sanitized HTML: values escaped). */
export function fillStorePlaceholders(
  text: string,
  store: {
    name: string;
    phone: string;
    email: string;
    deliveryInsideDhaka: number;
    deliveryOutsideDhaka: number;
  },
  { html = false }: { html?: boolean } = {},
): string {
  const v = (s: string) => (html ? escapeHtml(s) : s);
  const taka = (n: number) => `৳${n.toLocaleString('en-US')}`;
  return text
    .replaceAll('{store_name}', v(store.name))
    .replaceAll('{phone}', v(store.phone))
    .replaceAll('{email}', v(store.email))
    .replaceAll('{delivery_inside}', taka(store.deliveryInsideDhaka))
    .replaceAll('{delivery_outside}', taka(store.deliveryOutsideDhaka));
}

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

// ---------------------------------------------------------------- pages

/**
 * Content → Pages: policy-style pages (shipping, returns, privacy, terms, …). Live pages are the
 * sections of the Policies page (/policies/privacy-policy#<slug>) and also stand alone at
 * /pages/<slug>. The body is sanitized HTML and may use STORE_PLACEHOLDERS.
 */
export interface PageInput {
  title: string;
  slug: string;
  bodyHtml: string;
  metaDescription: string | null;
  isActive: boolean;
}

export interface AdminContentPage extends PageInput {
  id: string;
  position: number;
  updatedAt: string;
}

export interface PublicPage {
  slug: string;
  title: string;
  bodyHtml: string;
  metaDescription: string | null;
  updatedAt: string;
}

export const PAGE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
