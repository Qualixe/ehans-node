import type {
  ProductVideo,
  CategorySummary,
  CrossSellCard,
  ProductBundleDto,
  ProductCard,
  ProductDetail,
  ProductImageDto,
  ProductSpecification,
} from '@ehans/shared';
import { PRODUCT_OPTION_DISPLAYS, type ProductOptionDisplay, quantityLimit } from '@ehans/shared';
import { Prisma } from '../../generated/prisma/client.js';
import { PRODUCT_VIDEO_PATH, PRODUCT_VIDEO_POSTER_PATH } from '../uploads/uploads.service.js';

export const categorySummarySelect = {
  id: true,
  slug: true,
  name: true,
  image: true,
} satisfies Prisma.CategorySelect;

/** Relations needed to render a product card. */
export const productCardInclude = {
  images: { orderBy: { position: 'asc' }, take: 2, select: { path: true, alt: true } },
  category: { select: categorySummarySelect },
  options: { select: { id: true }, take: 1 },
  bundles: { select: { id: true }, where: { quantity: { gt: 1 } }, take: 1 },
} satisfies Prisma.ProductInclude;

export type ProductCardRecord = Prisma.ProductGetPayload<{ include: typeof productCardInclude }>;

export const productDetailInclude = {
  images: { orderBy: { position: 'asc' }, select: { id: true, path: true, alt: true } },
  category: { select: { ...categorySummarySelect, parent: { select: categorySummarySelect } } },
  options: { orderBy: { position: 'asc' } },
  variants: { orderBy: { position: 'asc' }, include: { image: { select: { path: true } } } },
  bundles: { orderBy: { quantity: 'asc' } },
  relations: {
    orderBy: { position: 'asc' },
    where: { relatedProduct: { isActive: true } },
    include: {
      relatedProduct: {
        include: {
          ...productCardInclude,
          variants: {
            orderBy: { position: 'asc' },
            select: {
              id: true,
              title: true,
              price: true,
              compareAtPrice: true,
              stock: true,
              image: { select: { path: true, alt: true } },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.ProductInclude;

export type ProductDetailRecord = Prisma.ProductGetPayload<{
  include: typeof productDetailInclude;
}>;

export function discountPercent(price: number, compareAtPrice: number | null): number | null {
  if (!compareAtPrice || compareAtPrice <= price) return null;
  // rounded down, like the live theme (240/360 off → -66%)
  return Math.floor(((compareAtPrice - price) / compareAtPrice) * 100);
}

const image = (
  img: { path: string; alt: string | null } | undefined,
  fallbackAlt: string,
): ProductImageDto | null => (img ? { url: img.path, alt: img.alt ?? fallbackAlt } : null);

const toCategorySummary = (c: CategorySummary): CategorySummary => ({
  id: c.id,
  slug: c.slug,
  name: c.name,
  image: c.image,
});

export function toProductCard(p: ProductCardRecord): ProductCard {
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    price: p.price,
    compareAtPrice: p.compareAtPrice,
    discountPercent: discountPercent(p.price, p.compareAtPrice),
    image: image(p.images[0], p.name),
    hoverImage: image(p.images[1], p.name),
    ratingAverage: p.ratingAverage === null ? null : Number(p.ratingAverage),
    ratingCount: p.ratingCount,
    // pre-order products stay orderable when out of stock
    inStock: p.stock > 0 || p.allowPreorder,
    category: toCategorySummary(p.category),
    hasVariants: p.options.length > 0,
    hasBundles: p.bundlesEnabled && p.bundles.length > 0,
  };
}

function specifications(value: Prisma.JsonValue | null): ProductSpecification[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row) =>
    row &&
    typeof row === 'object' &&
    !Array.isArray(row) &&
    typeof row.label === 'string' &&
    typeof row.value === 'string'
      ? [{ label: row.label, value: row.value }]
      : [],
  );
}

/** The product's uploaded video paths (products.videos JSON). */
/** Saved videos: `{ src, poster }` (older products saved plain paths: no cover). */
export function videosOf(value: Prisma.JsonValue | null): ProductVideo[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((v): ProductVideo[] => {
    if (typeof v === 'string') return PRODUCT_VIDEO_PATH.test(v) ? [{ src: v, poster: null }] : [];
    if (!v || typeof v !== 'object' || Array.isArray(v)) return [];
    const src = typeof v.src === 'string' ? v.src : '';
    const poster =
      typeof v.poster === 'string' && PRODUCT_VIDEO_POSTER_PATH.test(v.poster) ? v.poster : null;
    return PRODUCT_VIDEO_PATH.test(src) ? [{ src, poster }] : [];
  });
}

function faqsOf(value: Prisma.JsonValue | null): { question: string; answer: string }[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row) =>
    row &&
    typeof row === 'object' &&
    !Array.isArray(row) &&
    typeof row.question === 'string' &&
    typeof row.answer === 'string'
      ? [{ question: row.question, answer: row.answer }]
      : [],
  );
}

function swatches(value: Prisma.JsonValue | null): Record<string, string> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return Object.fromEntries(
    Object.entries(value).filter((e): e is [string, string] => typeof e[1] === 'string'),
  );
}

export function toProductDetail(p: ProductDetailRecord, related: ProductCard[]): ProductDetail {
  const card = toProductCard({
    ...p,
    images: p.images.slice(0, 2),
    category: p.category,
    options: p.options.slice(0, 1).map((o) => ({ id: o.id })),
  });
  // the admin can switch Bundle & Save off per product: then the page shows no tiers
  const bundles: ProductBundleDto[] = (p.bundlesEnabled ? p.bundles : []).map((b) => ({
    quantity: b.quantity,
    title: b.title,
    discountPercent: b.discountPercent,
    price: b.price,
    compareAtPrice: b.compareAtPrice,
    perPieceText: b.perPieceText,
    image: b.image,
    badge: b.badge,
    freeDelivery: b.freeDelivery,
    isDefault: b.isDefault,
  }));
  const relationCards = (type: 'BUY_WITH' | 'UPSELL'): CrossSellCard[] =>
    p.relations
      .filter((r) => r.type === type)
      .map(({ relatedProduct: rp }) => {
        const card = toProductCard(rp);
        // dropdown switched off: only the default (first in-stock) variant is offered
        const offered = rp.variantPickerEnabled
          ? rp.variants
          : [rp.variants.find((v) => v.stock > 0) ?? rp.variants[0]].filter(
              (v): v is (typeof rp.variants)[number] => Boolean(v),
            );
        return {
          ...card,
          // variants only matter when the shopper has to choose one
          variants: card.hasVariants
            ? offered.map((v) => ({
                id: v.id,
                title: v.title,
                price: v.price,
                compareAtPrice:
                  v.compareAtPrice && v.compareAtPrice > v.price ? v.compareAtPrice : null,
                inStock: v.stock > 0,
                image: image(v.image ?? undefined, rp.name),
              }))
            : [],
        };
      });

  return {
    ...card,
    sku: p.sku,
    brand: p.brand,
    tags: p.tags,
    shortDescription: p.shortDescription,
    descriptionHtml: p.description,
    specifications: [
      ...specifications(p.specifications),
      { label: 'Category', value: p.category.name },
    ],
    images: p.images.map((img, i) => ({
      url: img.path,
      alt: img.alt ?? (i === 0 ? p.imageAlt : null) ?? p.name,
    })),
    stock: p.stock,
    soldCount: p.soldCount,
    options: p.options.map((o) => ({
      name: o.name,
      values: o.values,
      swatches: swatches(o.swatches),
      display: (PRODUCT_OPTION_DISPLAYS as readonly string[]).includes(o.display)
        ? (o.display as ProductOptionDisplay)
        : 'buttons',
    })),
    variants: p.variants.map((v) => ({
      id: v.id,
      title: v.title,
      options: [v.option1, v.option2, v.option3].filter((o): o is string => Boolean(o)),
      price: v.price,
      compareAtPrice: v.compareAtPrice,
      stock: v.stock,
      imageUrl: v.image?.path ?? null,
    })),
    variantPickerEnabled: p.variantPickerEnabled,
    bundles,
    buyWith: relationCards('BUY_WITH'),
    upsells: relationCards('UPSELL'),
    buyWithTitle: p.buyWithTitle,
    upsellTitle: p.upsellTitle,
    related,
    breadcrumbs: [p.category.parent, p.category]
      .filter((c): c is NonNullable<typeof c> => Boolean(c))
      .map(toCategorySummary),
    preorder: p.allowPreorder,
    orderLimit: quantityLimit(
      p.maxPerOrder,
      bundles.map((b) => b.quantity),
    ),
    faqSource: p.faqSource === 'custom' ? 'custom' : 'default',
    faqs: faqsOf(p.faqs),
    videos: videosOf(p.videos),
  };
}
