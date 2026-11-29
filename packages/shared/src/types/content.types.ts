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

// ---------------------------------------------------------------- blog

/** The blog's category tabs (and the article page's "Categories" box). */
export const BLOG_CATEGORIES = {
  baby: 'Baby Care',
  kitchen: 'Home & Kitchen',
  beauty: 'Beauty & Lifestyle',
  guide: 'Buying Guide',
} as const;
export type BlogCategory = keyof typeof BLOG_CATEGORIES;
export const BLOG_CATEGORY_KEYS = Object.keys(BLOG_CATEGORIES) as BlogCategory[];

export const BLOG_LIMITS = { highlights: 5, highlight: 120, comment: 2000 } as const;

/** What the admin saves (the cover image is uploaded alongside). */
export interface BlogPostInput {
  title: string;
  /** /blog/<slug> */
  slug: string;
  category: BlogCategory;
  /** Card and featured-article text. */
  excerpt: string;
  /** Sanitized HTML; each heading (h2) becomes an entry of "In this article". */
  bodyHtml: string;
  /** Up to 5 short points shown when the post is the featured article. */
  highlights: string[];
  /** "Used in this article" product card. */
  productId: string | null;
  isFeatured: boolean;
  /** false = draft (only staff see it in the admin). */
  published: boolean;
}

export interface AdminBlogPost extends BlogPostInput {
  id: string;
  coverImage: string | null;
  publishedAt: string | null;
  readMinutes: number;
  comments: { approved: number; pending: number };
  product: { id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface BlogCard {
  slug: string;
  title: string;
  category: BlogCategory;
  excerpt: string;
  highlights: string[];
  coverImage: string | null;
  publishedAt: string;
  readMinutes: number;
  isFeatured: boolean;
}

export interface PublicBlogComment {
  id: string;
  name: string;
  body: string;
  createdAt: string;
}

export interface PublicBlogPost extends BlogCard {
  /** with id="section-N" on every h2 (the table of contents links to them) */
  bodyHtml: string;
  toc: { id: string; text: string }[];
  product: { name: string; slug: string; image: string | null; price: number } | null;
  previous: Pick<BlogCard, 'slug' | 'title'> | null;
  next: Pick<BlogCard, 'slug' | 'title'> | null;
  comments: PublicBlogComment[];
}

export interface BlogCommentInput {
  name: string;
  body: string;
}

export type CommentFilter = 'pending' | 'approved' | 'all';

export interface AdminBlogComment extends PublicBlogComment {
  approved: boolean;
  post: { slug: string; title: string };
}

export interface CommentsPage extends AdminPage<AdminBlogComment> {
  counts: { pending: number; approved: number };
}

export const BLOG_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
