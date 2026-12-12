import type { AdminPage } from './admin.types.js';
import type { ProductCard } from './catalog.types.js';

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
  /** products placed inside the article (<div data-product="slug"></div>), shop-visible ones */
  products: ProductCard[];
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

// ---------------------------------------------------------------- home page + footer

/**
 * Content → Home banners / Featured collections (app_settings "home"). Images are /uploads/home/…
 * paths (or the bundled launch files). Links: a store path ("/collections/baby-care") or https URL.
 */
export interface HeroSlide {
  desktop: string;
  /** null = the desktop image on phones too */
  mobile: string | null;
  heading: string;
  href: string;
}

export interface GridBanner {
  desktop: string;
  mobile: string | null;
  title: string;
  text: string;
  href: string;
}

export interface HomeContent {
  heroSlides: HeroSlide[];
  /** The theme's banner grid has up to 3 places. */
  gridBanners: GridBanner[];
  /** The product grid under the banners ("Trending Items"): a collection, in its manual order. */
  featured: { collection: string; title: string };
}

export const HOME_LIMITS = { heroSlides: 8, gridBanners: 3 } as const;

export const DEFAULT_HOME_CONTENT: HomeContent = {
  heroSlides: [
    {
      desktop: '/assets/live/hero/hero-1.webp',
      mobile: '/assets/live/hero/hero-1-mobile.webp',
      heading: 'Bangladeshi fast-growing e-commerce brand',
      href: '/collections',
    },
  ],
  gridBanners: [
    {
      desktop: '/assets/live/banners/banner-1.webp',
      mobile: '/assets/live/banners/banner-1-mobile.webp',
      title: 'Women’s Essentials',
      text: 'Beauty, care & style picks for every day',
      href: '/collections/women-s-essentials',
    },
    {
      desktop: '/assets/live/banners/banner-2.webp',
      mobile: '/assets/live/banners/banner-2-mobile.webp',
      title: 'Home & Kitchen',
      text: 'Cook, serve & live better',
      href: '/collections/home-kitchen',
    },
    {
      desktop: '/assets/live/banners/banner-3.webp',
      mobile: '/assets/live/banners/banner-3-mobile.webp',
      title: 'Man’s Essentials',
      text: 'Grooming & style for him',
      href: '/collections/man-s-essentials',
    },
  ],
  featured: { collection: 'trendy-items', title: 'Trending Items' },
};

/** Content → Footer (app_settings "footer"). "Get In Touch" comes from Store settings. */
export interface FooterLink {
  label: string;
  href: string;
}
export interface FooterColumn {
  title: string;
  links: FooterLink[];
}
export interface FooterContent {
  aboutText: string;
  /** The theme's three link columns. */
  columns: [FooterColumn, FooterColumn, FooterColumn];
}

export const FOOTER_LIMITS = { links: 10, label: 60 } as const;

export const DEFAULT_FOOTER: FooterContent = {
  aboutText:
    'ইহান্স মার্ট - আপনার স্মার্ট অনলাইন শপিং পার্টনার। Quality products, honest prices and cash on delivery — anywhere in Bangladesh.',
  columns: [
    {
      title: 'Shop',
      links: [
        { label: 'Baby Care', href: '/collections/baby-care' },
        { label: 'Women’s Essentials', href: '/collections/women-s-essentials' },
        { label: 'Man’s Essentials', href: '/collections/man-s-essentials' },
        { label: 'Lifestyle', href: '/collections/lifestyle' },
      ],
    },
    {
      title: 'Quick Links',
      links: [
        { label: 'Home', href: '/' },
        { label: 'All products', href: '/collections' },
        { label: 'About us', href: '/about' },
        { label: 'Blogs', href: '/blog' },
        { label: 'Contact us', href: '/contact' },
        { label: 'FAQ', href: '/faq' },
        { label: 'My cart', href: '/cart' },
      ],
    },
    {
      title: 'Customer Care',
      links: [
        { label: 'Shipping Policy', href: '/policies/privacy-policy#shipping' },
        { label: 'Return Policy', href: '/policies/privacy-policy#refund' },
        { label: 'Exchange Policy', href: '/policies/privacy-policy#exchange' },
        { label: 'Privacy Policy', href: '/policies/privacy-policy#privacy' },
        { label: 'Terms Of Service', href: '/policies/privacy-policy#terms' },
      ],
    },
  ],
};

/** A link the admin may set: a store path or an http(s) URL. */
export const CONTENT_HREF = /^(\/(?!\/)[^\s]*|https?:\/\/[^\s]+)$/;

/**
 * The questions a product with "Default" FAQ shows: Content → FAQs of the Products topic, in
 * their order; when that topic is empty, the first question of each topic (as before).
 */
export function defaultProductFaqs<T extends { category: FaqCategory }>(storeFaqs: T[]): T[] {
  const products = storeFaqs.filter((f) => f.category === 'product');
  if (products.length) return products;
  return FAQ_CATEGORY_KEYS.flatMap((c) => storeFaqs.find((f) => f.category === c) ?? []);
}
