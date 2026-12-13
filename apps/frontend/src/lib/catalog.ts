import type {
  ProductReviewsPage,
  CategoryNode,
  HomeCatalog,
  ProductCard,
  ProductDetail,
  ProductListResponse,
  ProductSort,
  PublicLandingPage,
} from '@ehans/shared';
import { cacheLife, cacheTag } from 'next/cache';
import { ApiError, apiFetch } from './api-client';

// Demo data (generated from the backend seed catalog). Used as a fallback when
// the backend is not running, so the storefront can be previewed standalone.
// Regenerate with: node scripts/generate-demo-data.mjs
import localCategories from '@/data/categories.json';
import localHome from '@/data/home.json';
import localProducts from '@/data/products.json';
import localProductLists from '@/data/product-lists.json';

/**
 * Server-side catalog reads. Each is a `use cache` function: results are cached
 * at runtime for a few minutes (callers run after `connection()`, so nothing is
 * fetched at build time). Tags allow on-demand revalidation from the admin later.
 *
 * Every function tries the live API first and falls back to bundled demo JSON when
 * the backend is unreachable. This lets you run `pnpm dev` without the backend.
 */

export async function getCategories(): Promise<CategoryNode[]> {
  'use cache';
  cacheTag('catalog', 'categories');
  try {
    const live = await apiFetch<CategoryNode[]>('/catalog/categories');
    cacheLife('minutes');
    return live;
  } catch {
    fallbackLife();
    return localCategories as unknown as CategoryNode[];
  }
}

export async function getHomeCatalog(): Promise<HomeCatalog> {
  'use cache';
  cacheTag('catalog', 'home');
  try {
    const live = await apiFetch<HomeCatalog>('/catalog/home');
    cacheLife('minutes');
    return live;
  } catch {
    fallbackLife();
    return localHome as unknown as HomeCatalog;
  }
}

export interface ProductListParams {
  category?: string;
  q?: string;
  sort?: ProductSort;
  page?: number;
  pageSize?: number;
}

export async function getProducts(params: ProductListParams): Promise<ProductListResponse> {
  'use cache';
  cacheTag('catalog', 'products');
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }
  try {
    const live = await apiFetch<ProductListResponse>(`/catalog/products?${search.toString()}`);
    cacheLife('minutes');
    return live;
  } catch {
    fallbackLife();
    return getLocalProducts(params);
  }
}

/** Returns null when the product does not exist (caller renders notFound()). */
/** First page of a product's approved reviews (newest first); refreshed with the catalog tag. */
export async function getProductReviews(slug: string): Promise<ProductReviewsPage | null> {
  'use cache';
  cacheTag('catalog', `product:${slug}`);
  cacheLife('minutes');
  try {
    return await apiFetch<ProductReviewsPage>(
      `/catalog/products/${encodeURIComponent(slug)}/reviews`,
    );
  } catch {
    return null;
  }
}

export async function getProduct(slug: string): Promise<ProductDetail | null> {
  'use cache';
  cacheTag('catalog', `product:${slug}`);
  try {
    const live = await apiFetch<ProductDetail>(`/catalog/products/${encodeURIComponent(slug)}`);
    cacheLife('minutes');
    return withDefaults(live);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      cacheLife('minutes');
      return null;
    }
    fallbackLife();
    // Backend unreachable — fall back to demo data
    const details = localProducts as unknown as Record<string, ProductDetail>;
    const local = details[slug];
    return local ? withDefaults(local) : null;
  }
}

/**
 * The demo data's ids are not database ids (a cart line made from them can't be ordered), so a
 * fallback answer is kept only briefly: the live catalog replaces it as soon as the API is back.
 */
function fallbackLife() {
  cacheLife({ stale: 0, revalidate: 5, expire: 30 });
}

/**
 * A live landing page (/lp/<slug>) with its product; null when it doesn't exist, is switched off
 * or its product is gone. Tagged "catalog" so admin saves (and product edits) refresh it.
 */
export async function getLandingPage(slug: string): Promise<PublicLandingPage | null> {
  'use cache';
  cacheLife('minutes');
  cacheTag('catalog', `landing:${slug}`);
  try {
    const page = await apiFetch<PublicLandingPage>(`/landing/${encodeURIComponent(slug)}`);
    return { ...page, product: withDefaults(page.product) };
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) return null;
    throw error;
  }
}

/**
 * Fills fields added after the demo data (src/data/products.json) was generated, so a product
 * from either source has the current shape (e.g. cross-sell cards always carry `variants`).
 */
function withDefaults(p: ProductDetail): ProductDetail {
  const card = (c: ProductDetail['buyWith'][number]) => ({ ...c, variants: c.variants ?? [] });
  return {
    ...p,
    options: p.options ?? [],
    variants: p.variants ?? [],
    variantPickerEnabled: p.variantPickerEnabled ?? true,
    // demo data bundles are "N% off" and have no fixed price
    bundles: (p.bundles ?? []).map((b) => ({
      ...b,
      price: b.price ?? null,
      compareAtPrice: b.compareAtPrice ?? null,
      perPieceText: b.perPieceText ?? null,
      image: b.image ?? null,
    })),
    faqSource: p.faqSource ?? (p.faqs?.length ? 'custom' : 'default'),
    faqs: p.faqs ?? [],
    videos: p.videos ?? [],
    buyWith: (p.buyWith ?? []).map(card),
    upsells: (p.upsells ?? []).map(card),
    buyWithTitle: p.buyWithTitle ?? null,
    upsellTitle: p.upsellTitle ?? null,
    related: p.related ?? [],
  };
}

// ── Local demo data helpers ─────────────────────────────────────────────────

function getLocalProducts(params: ProductListParams): ProductListResponse {
  const lists = localProductLists as unknown as Record<string, ProductListResponse>;
  const list = lists[params.category ?? '__all__'] ?? lists['__all__'];
  if (!list) {
    return {
      items: [],
      page: 1,
      pageSize: 24,
      total: 0,
      totalPages: 1,
      priceRange: { min: 0, max: 0 },
    };
  }

  let items = [...list.items] as ProductCard[];

  // Search filter (name or slug)
  if (params.q) {
    const q = params.q.toLowerCase();
    items = items.filter(
      (p) => p.name.toLowerCase().includes(q) || p.slug.toLowerCase().includes(q),
    );
  }

  // Sort
  switch (params.sort) {
    case 'price-asc':
      items.sort((a, b) => a.price - b.price);
      break;
    case 'price-desc':
      items.sort((a, b) => b.price - a.price);
      break;
    // 'manual', 'featured', 'newest', 'best-selling' — keep original order
  }

  // Paginate
  const page = params.page ?? 1;
  const pageSize = params.pageSize ?? 24;
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const start = (page - 1) * pageSize;
  const pageItems = items.slice(start, start + pageSize);

  const prices = list.items.map((p) => p.price);
  return {
    items: pageItems,
    page,
    pageSize,
    total,
    totalPages,
    priceRange: { min: Math.min(...prices), max: Math.max(...prices) },
  };
}
