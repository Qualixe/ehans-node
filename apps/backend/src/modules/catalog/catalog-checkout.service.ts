import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import {
  BUMP_DISCOUNT_PERCENT,
  bumpPrice,
  bundleDiscount,
  type CheckoutItemInput,
  type OrderBump,
  type OrderBumpOffer,
  type CheckoutLine,
  MAX_BUNDLE_PIECES,
  postOfferPackPrice,
  type PostOffer,
  type PostOfferChoice,
  quantityLimit,
  type PosCatalog,
  type ProductEconomics,
  type StockChoice,
} from '@ehans/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';

/** A priced line plus what the order needs to reserve stock and apply delivery rules. */
/** What reserving or releasing stock needs from an order line. */
/** A product's first sentence as plain text (at most 120 characters), for a short offer card. */
export function blurbOf(html: string | null | undefined, max = 120): string | null {
  const text = (html ?? '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return null;
  const first = text.split(/(?<=[।!?.])\s+/).find((x) => x.length > 12) ?? text;
  return first.length > max ? `${first.slice(0, max - 1).trimEnd()}…` : first;
}

/** What an offer card needs from a product (order bump, thank-you offer). */
const OFFER_SELECT = {
  id: true,
  name: true,
  price: true,
  stock: true,
  shortDescription: true,
  description: true,
  images: { orderBy: { position: 'asc' as const }, take: 1, select: { path: true } },
  options: { select: { id: true }, take: 1 },
  variants: {
    orderBy: { position: 'asc' as const },
    select: { id: true, title: true, price: true, stock: true, image: { select: { path: true } } },
  },
} satisfies Prisma.ProductSelect;
type OfferRow = Prisma.ProductGetPayload<{ select: typeof OFFER_SELECT }>;

/** How an offer may be priced. */
export interface OfferPricing {
  /** offer it at the regular price too (thank-you offer with no extra discount) */
  fullPrice?: boolean;
}

/**
 * The offer for one product, or null: products with options offer their first variant in
 * stock; only what is on the shelf now (it ships in the same parcel); and only when `priceOf`
 * really makes it cheaper (unless `fullPrice`).
 */
function offerOf(
  p: OfferRow,
  priceOf: (price: number) => number,
  pricing: OfferPricing = {},
): OrderBumpOffer | null {
  const hasOptions = p.options.length > 0;
  const variant = hasOptions
    ? p.variants.find((v) => v.stock > 0)
    : p.variants.length === 1
      ? p.variants[0]
      : undefined;
  if (hasOptions && !variant) return null;
  const stock = variant ? variant.stock : p.stock;
  if (stock <= 0) return null;
  const compareAt = variant?.price ?? p.price;
  const price = priceOf(compareAt);
  if (price > compareAt || (price === compareAt && !pricing.fullPrice)) return null;
  return {
    productId: p.id,
    variantId: variant?.id ?? null,
    name: p.name,
    variantTitle: hasOptions && variant ? variant.title : null,
    image: variant?.image?.path ?? p.images[0]?.path ?? null,
    compareAt,
    price,
    blurb: blurbOf(p.shortDescription || p.description),
  };
}

export type StockLine = Pick<CheckoutLine, 'productId' | 'variantId' | 'name' | 'quantity'> & {
  /** the product takes orders when out of stock: its stock may go below zero */
  preorder?: boolean;
};

export interface ProductFacts {
  name: string;
  category: string;
  stock: number;
  image: string | null;
  defaultCost: number | null;
  variantCost: Map<string, number | null>;
}

export interface ResolvedLine extends CheckoutLine {
  /** The bundle tier applied to this line gives free delivery. */
  freeDelivery: boolean;
  /** pre-order product: sold even when out of stock */
  preorder?: boolean;
}

/**
 * Catalog side of checkout (glowy QuickCheckout::lines + OrderService::reserve): turns
 * "product, variant, quantity" into lines priced from the catalog, and reserves stock.
 * Exported for the orders module, which never reads catalog tables itself.
 */
@Injectable()
export class CatalogCheckoutService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Prices the lines from the catalog. Storefront checkout applies Bundle & Save and
   * quantityLimit() (10 per item, more when a bundle is bigger); POS sells at the plain price (glowy PosController) up to 100.
   */
  async resolve(
    items: CheckoutItemInput[],
    {
      bundles = true,
      maxQuantity = MAX_BUNDLE_PIECES,
      checkStock = true,
      checkLimit = true,
    }: {
      bundles?: boolean;
      maxQuantity?: number;
      /** false: staff editing an order (its own units go back first; reserve() checks later) */
      checkStock?: boolean;
      /** false: the checkout page's stock report prices lines above the limit (`limit` on the line) */
      checkLimit?: boolean;
    } = {},
  ): Promise<ResolvedLine[]> {
    if (!items.length) throw new BadRequestException(['Your bag is empty.']);
    const products = await this.prisma.product.findMany({
      where: { id: { in: [...new Set(items.map((i) => i.productId))] }, isActive: true },
      select: {
        id: true,
        name: true,
        price: true,
        stock: true,
        bundlesEnabled: true,
        maxPerOrder: true,
        allowPreorder: true,
        images: { orderBy: { position: 'asc' }, take: 1, select: { path: true } },
        options: { select: { name: true }, orderBy: { position: 'asc' } },
        variants: {
          orderBy: { position: 'asc' },
          select: {
            id: true,
            title: true,
            price: true,
            stock: true,
            image: { select: { path: true } },
          },
        },
        bundles: {
          select: { quantity: true, discountPercent: true, price: true, freeDelivery: true },
        },
      },
    });

    // the same product/variant twice (e.g. cart lines at different bundle prices) is one line
    const merged = new Map<string, CheckoutItemInput>();
    for (const item of items) {
      const key = `${item.productId}:${item.variantId ?? ''}`;
      const prev = merged.get(key);
      merged.set(key, { ...item, quantity: (prev?.quantity ?? 0) + item.quantity });
    }

    return [...merged.values()].map((item) => {
      const product = products.find((p) => p.id === item.productId);
      if (!product) {
        throw new BadRequestException(['A product in your order is no longer available.']);
      }
      const hasOptions = product.options.length > 0;
      let variant = item.variantId
        ? product.variants.find((v) => v.id === item.variantId)
        : undefined;
      if (item.variantId && !variant) {
        throw new BadRequestException([`“${product.name}”: that option is no longer available.`]);
      }
      if (hasOptions && !variant) {
        throw new BadRequestException([
          `Please choose an available ${product.options.map((o) => o.name.toLowerCase()).join(' / ')} for “${product.name}”.`,
        ]);
      }
      // a product without options may still have its single "Default Title" variant (admin-made)
      if (!hasOptions && !variant && product.variants.length === 1) variant = product.variants[0];

      // storefront: the product's own max per order, else 10 raised to its biggest bundle
      const limit = bundles
        ? quantityLimit(
            product.maxPerOrder,
            product.bundlesEnabled ? product.bundles.map((b) => b.quantity) : [],
          )
        : maxQuantity;
      if (checkLimit && item.quantity > limit) {
        throw new BadRequestException([
          `You can order at most ${limit} of “${product.name}” at a time.`,
        ]);
      }
      const available = variant ? variant.stock : product.stock;
      const stockChecked = checkStock && !product.allowPreorder;
      if (stockChecked && available <= 0) {
        throw new BadRequestException([`Sorry, “${product.name}” is out of stock.`]);
      }
      if (stockChecked && item.quantity > available) {
        throw new BadRequestException([`Only ${available} of “${product.name}” left in stock.`]);
      }

      const unitPrice = variant?.price ?? product.price;
      // Bundle & Save: the biggest bundle not above the quantity ("3 pieces for ৳999")
      const tier = (bundles && product.bundlesEnabled ? product.bundles : [])
        .filter((b) => b.quantity <= item.quantity)
        .sort((a, b) => b.quantity - a.quantity)[0];
      const lineSubtotal = unitPrice * item.quantity;
      // whole taka, like every money value in the shop
      const lineDiscount = tier ? bundleDiscount(unitPrice, item.quantity, tier) : 0;
      const discountPercent = lineSubtotal ? Math.round((lineDiscount / lineSubtotal) * 100) : 0;
      return {
        productId: product.id,
        variantId: variant?.id ?? null,
        name: product.name,
        variantTitle: hasOptions && variant ? variant.title : null,
        image: variant?.image?.path ?? product.images[0]?.path ?? null,
        unitPrice,
        quantity: item.quantity,
        discountPercent,
        lineSubtotal,
        lineDiscount,
        stock: available,
        limit,
        freeDelivery: tier?.freeDelivery ?? false,
        preorder: product.allowPreorder,
      };
    });
  }

  /**
   * Checkout order bump: the "Checkout offer" product set on the cart's products (product form).
   * With several products in the cart, the most expensive one's offer is shown; when that one
   * can't be offered (not set, in the cart, hidden or out of stock) the next most expensive is
   * tried. Priced at bumpPrice() with the product's Checkout offer discount (`percent` on the
   * offer), or at `priceOf` when given (the thank-you offer); products with options offer their
   * first variant in stock. null when none fits.
   */
  async bumpOffer(
    productIds: string[],
    priceOf?: (price: number) => number,
    pricing: OfferPricing = {},
  ): Promise<OrderBumpOffer | null> {
    const ids = [...new Set(productIds)];
    if (!ids.length) return null;
    const rows = await this.prisma.product.findMany({
      where: { id: { in: ids }, checkoutOfferId: { not: null, notIn: ids } },
      select: {
        price: true,
        createdAt: true,
        checkoutOfferPercent: true,
        checkoutOfferNote: true,
        checkoutOffer: { select: { ...OFFER_SELECT, isActive: true } },
      },
    });
    rows.sort((a, b) => b.price - a.price || a.createdAt.getTime() - b.createdAt.getTime());
    for (const row of rows) {
      if (!row.checkoutOffer?.isActive) continue;
      if (priceOf) {
        const offer = offerOf(row.checkoutOffer, priceOf, pricing);
        if (offer) return offer;
        continue;
      }
      const percent = row.checkoutOfferPercent ?? BUMP_DISCOUNT_PERCENT;
      const offer = offerOf(row.checkoutOffer, (price) => bumpPrice(price, percent), pricing);
      // the product's own line under the offer (null = the store's text)
      if (offer) return { ...offer, percent, note: row.checkoutOfferNote };
    }
    return null;
  }

  /**
   * Product form → Thank-you offer of these (ordered) products: the offer product and its own
   * percent (null = the store's), most expensive ordered product first, as the checkout offer.
   * Offers that are among the products themselves are skipped.
   */
  async postOfferChoices(
    productIds: string[],
  ): Promise<{ productId: string; percent: number | null }[]> {
    const ids = [...new Set(productIds)];
    if (!ids.length) return [];
    const rows = await this.prisma.product.findMany({
      where: { id: { in: ids }, postOfferId: { not: null, notIn: ids } },
      select: { price: true, createdAt: true, postOfferId: true, postOfferPercent: true },
    });
    rows.sort((a, b) => b.price - a.price || a.createdAt.getTime() - b.createdAt.getTime());
    return rows.map((r) => ({ productId: r.postOfferId!, percent: r.postOfferPercent }));
  }

  /**
   * The order bump with its choices for the checkout card: in-stock variants and the product's
   * Bundle & Save packs, priced at the bump's percent (as the thank-you offer's card).
   */
  async bumpDetails(offer: OrderBumpOffer): Promise<OrderBump> {
    const details = await this.postOfferDetails(
      offer,
      offer.percent ?? BUMP_DISCOUNT_PERCENT,
      true,
    );
    return {
      ...offer,
      stock: details.stock,
      variants: details.variants,
      packs: details.packs,
      singleTitle: details.singleTitle ?? null,
    };
  }

  /**
   * The order bump as the shopper picked it (variant, 1 piece or one of its packs), checked and
   * priced again here like the thank-you offer; no pick = bumpLine().
   */
  async bumpChoiceLine(
    offer: OrderBumpOffer,
    choice: PostOfferChoice | null | undefined,
  ): Promise<ResolvedLine> {
    const variantId = choice?.variantId ?? null;
    const quantity = choice?.quantity ?? 1;
    if ((!variantId || variantId === offer.variantId) && quantity === 1) {
      return this.bumpLine(offer);
    }
    return this.postOfferLine(
      offer,
      { variantId, quantity },
      offer.percent ?? BUMP_DISCOUNT_PERCENT,
      true,
    );
  }

  /**
   * The first cross-sell of these products ("Buy it with" first, then upsells, in the admin's
   * order) that is on sale, not among them and in stock: the thank-you offer's fallback.
   */
  async crossSellOffer(
    productIds: string[],
    priceOf: (price: number) => number,
    pricing: OfferPricing = {},
  ): Promise<OrderBumpOffer | null> {
    const ids = [...new Set(productIds)];
    if (!ids.length) return null;
    const relations = await this.prisma.productRelation.findMany({
      where: {
        productId: { in: ids },
        relatedProductId: { notIn: ids },
        relatedProduct: { isActive: true },
      },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
      select: { productId: true, type: true, relatedProduct: { select: OFFER_SELECT } },
    });
    // cart order first, then "Buy it with" before upsells
    const rank = (r: (typeof relations)[number]) =>
      ids.indexOf(r.productId) * 2 + (r.type === 'BUY_WITH' ? 0 : 1);
    for (const r of [...relations].sort((a, b) => rank(a) - rank(b))) {
      const offer = offerOf(r.relatedProduct, priceOf, pricing);
      if (offer) return offer;
    }
    return null;
  }

  /**
   * An offer from these products, tried in the order given (the first on sale, in stock and
   * cheaper at `priceOf`), never one of `exclude`. The thank-you offer's fallback when the order
   * has no cross-sell: best sellers, else any product.
   */
  async offerFromProducts(
    candidates: string[],
    exclude: string[],
    priceOf: (price: number) => number,
    pricing: OfferPricing = {},
  ): Promise<OrderBumpOffer | null> {
    const ids = candidates.filter((id) => !exclude.includes(id));
    if (!ids.length) return null;
    const rows = await this.prisma.product.findMany({
      where: { id: { in: ids }, isActive: true },
      select: OFFER_SELECT,
    });
    const byId = new Map(rows.map((r) => [r.id, r]));
    for (const id of ids) {
      const row = byId.get(id);
      const offer = row ? offerOf(row, priceOf, pricing) : null;
      if (offer) return offer;
    }
    return null;
  }

  /** Every product on sale with stock (the last fallback for the thank-you offer). */
  async inStockProductIds(): Promise<string[]> {
    const rows = await this.prisma.product.findMany({
      where: {
        isActive: true,
        OR: [{ stock: { gt: 0 } }, { variants: { some: { stock: { gt: 0 } } } }],
      },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  /** What the thank-you offer's product can be taken as: its in-stock variants and its packs. */
  private async postOfferProduct(productId: string) {
    return this.prisma.product.findFirst({
      where: { id: productId, isActive: true },
      select: {
        id: true,
        name: true,
        price: true,
        compareAtPrice: true,
        stock: true,
        bundlesEnabled: true,
        images: { orderBy: { position: 'asc' }, take: 1, select: { path: true } },
        options: { select: { id: true }, take: 1 },
        variants: {
          orderBy: { position: 'asc' },
          select: {
            id: true,
            title: true,
            price: true,
            compareAtPrice: true,
            stock: true,
            image: { select: { path: true } },
          },
        },
        bundles: {
          orderBy: { quantity: 'asc' },
          select: {
            quantity: true,
            title: true,
            discountPercent: true,
            price: true,
            compareAtPrice: true,
          },
        },
      },
    });
  }

  /**
   * The thank-you offer with its choices: the in-stock variants (a product with options) and,
   * when `packs` is on, its Bundle & Save packs of 2+ pieces that the shelf can fill.
   */
  async postOfferDetails(
    offer: OrderBumpOffer,
    percent: number,
    packs: boolean,
  ): Promise<PostOffer> {
    const p = await this.postOfferProduct(offer.productId);
    const hasOptions = (p?.options.length ?? 0) > 0;
    const variants = hasOptions
      ? (p?.variants ?? [])
          .filter((v) => v.stock > 0)
          .map((v) => ({
            id: v.id,
            title: v.title,
            image: v.image?.path ?? null,
            price: v.price ?? p!.price,
            // the option's own "was" price only, as on the product page (never the product's)
            compareAt:
              v.compareAtPrice && v.compareAtPrice > (v.price ?? p!.price)
                ? v.compareAtPrice
                : null,
            stock: Math.min(v.stock, MAX_BUNDLE_PIECES),
          }))
      : [];
    const single = !hasOptions && p?.variants.length === 1 ? p.variants[0] : undefined;
    const stock = Math.min(single ? single.stock : (p?.stock ?? 0), MAX_BUNDLE_PIECES);
    const most = hasOptions ? Math.max(0, ...variants.map((v) => v.stock)) : stock;
    const bundles = packs && p?.bundlesEnabled ? p.bundles : [];
    return {
      ...offer,
      percent,
      was: single?.compareAtPrice ?? p?.compareAtPrice ?? null,
      stock,
      variants,
      singleTitle: bundles.find((b) => b.quantity === 1)?.title.trim() || null,
      packs:
        packs && p?.bundlesEnabled
          ? p.bundles
              .filter((b) => b.quantity > 1 && b.quantity <= most)
              .map((b) => ({
                quantity: b.quantity,
                title: b.title,
                discountPercent: b.discountPercent,
                price: b.price,
                compareAtPrice: b.compareAtPrice,
              }))
          : [],
    };
  }

  /**
   * The shopper's pick on the thank-you offer as an order line: the variant (default = the
   * offer's) and 1 piece or one of the product's packs, priced by postOfferPackPrice().
   * Checked again here: on sale, the variant belongs to the product and the shelf has the pieces.
   */
  async postOfferLine(
    offer: OrderBumpOffer,
    choice: PostOfferChoice,
    percent: number,
    packs: boolean,
  ): Promise<ResolvedLine> {
    const p = await this.postOfferProduct(offer.productId);
    if (!p) throw new BadRequestException(['This offer is no longer available.']);
    const hasOptions = p.options.length > 0;
    const variantId = choice.variantId ?? offer.variantId;
    let variant = variantId ? p.variants.find((v) => v.id === variantId) : undefined;
    if (variantId && !variant) {
      throw new BadRequestException(['That option is no longer available.']);
    }
    if (hasOptions && !variant) throw new BadRequestException(['Please choose an option.']);
    if (!hasOptions && !variant && p.variants.length === 1) variant = p.variants[0];

    const quantity = choice.quantity ?? 1;
    const pack =
      quantity > 1
        ? packs && p.bundlesEnabled
          ? p.bundles.find((b) => b.quantity === quantity)
          : undefined
        : null;
    if (pack === undefined) throw new BadRequestException(['That pack is not on offer.']);
    const stock = variant ? variant.stock : p.stock;
    if (stock < quantity) {
      throw new BadRequestException([
        stock > 0 ? `Only ${stock} left in stock.` : 'Sorry, this is out of stock now.',
      ]);
    }
    const unit = variant?.price ?? p.price;
    const { perPiece, total } = postOfferPackPrice(
      unit,
      pack,
      percent,
      variant ? variant.compareAtPrice : p.compareAtPrice,
    );
    return {
      productId: p.id,
      variantId: variant?.id ?? null,
      name: p.name,
      variantTitle: hasOptions && variant ? variant.title : null,
      image: variant?.image?.path ?? p.images[0]?.path ?? null,
      unitPrice: perPiece,
      quantity,
      discountPercent: 0,
      lineSubtotal: total,
      lineDiscount: 0,
      freeDelivery: false,
    };
  }

  /** The order bump as an order line: one piece at the bump price, no bundle discount. */
  bumpLine(offer: OrderBumpOffer): ResolvedLine {
    return {
      productId: offer.productId,
      variantId: offer.variantId,
      name: offer.name,
      variantTitle: offer.variantTitle,
      image: offer.image,
      unitPrice: offer.price,
      quantity: 1,
      discountPercent: 0,
      lineSubtotal: offer.price,
      lineDiscount: 0,
      freeDelivery: false,
    };
  }

  /**
   * The POS product grid: every active product with its sellable variants (glowy
   * PosController@index), plus the top-level categories as department chips.
   */
  async posCatalog(): Promise<PosCatalog> {
    const [products, departments] = await Promise.all([
      this.prisma.product.findMany({
        where: { isActive: true },
        orderBy: { name: 'asc' },
        select: {
          id: true,
          name: true,
          sku: true,
          price: true,
          compareAtPrice: true,
          stock: true,
          images: { orderBy: { position: 'asc' }, take: 1, select: { path: true } },
          options: { select: { id: true } },
          variants: {
            orderBy: { position: 'asc' },
            select: { id: true, title: true, price: true, stock: true },
          },
          category: { select: { id: true, parentId: true } },
          bundlesEnabled: true,
          bundles: {
            orderBy: { quantity: 'asc' },
            select: { quantity: true, title: true, price: true, discountPercent: true },
          },
        },
      }),
      this.prisma.category.findMany({
        where: { parentId: null },
        orderBy: { position: 'asc' },
        select: { id: true, name: true },
      }),
    ]);
    return {
      products: products.map((p) => ({
        id: p.id,
        name: p.name,
        sku: p.sku,
        price: p.price,
        compareAtPrice: p.compareAtPrice && p.compareAtPrice > p.price ? p.compareAtPrice : null,
        stock: p.stock,
        image: p.images[0]?.path ?? null,
        department: p.category.parentId ?? p.category.id,
        // only products with options are sold by variant; single "Default Title" ones aren't
        variants: p.options.length
          ? p.variants.map((v) => ({ id: v.id, title: v.title, price: v.price, stock: v.stock }))
          : [],
        bundles: p.bundlesEnabled
          ? p.bundles
              .filter((b) => b.quantity > 1)
              .map((b) => ({
                quantity: b.quantity,
                title: b.title,
                price: b.price,
                discountPercent: b.discountPercent,
              }))
          : [],
      })),
      departments,
    };
  }

  /**
   * What the reports need about sold products: name, main category, stock, image and the
   * "cost per item" of each variant (a line without a variant uses the product's first one).
   */
  async reportFacts(productIds: string[]): Promise<Map<string, ProductFacts>> {
    const rows = await this.prisma.product.findMany({
      where: { id: { in: [...new Set(productIds)] } },
      select: {
        id: true,
        name: true,
        stock: true,
        category: { select: { name: true } },
        images: { orderBy: { position: 'asc' }, take: 1, select: { path: true } },
        variants: { orderBy: { position: 'asc' }, select: { id: true, costPerItem: true } },
      },
    });
    return new Map(
      rows.map((p) => [
        p.id,
        {
          name: p.name,
          category: p.category.name,
          stock: p.stock,
          image: p.images[0]?.path ?? null,
          defaultCost: p.variants[0]?.costPerItem ?? null,
          variantCost: new Map(p.variants.map((v) => [v.id, v.costPerItem])),
        },
      ]),
    );
  }

  /**
   * Price, cost per item and stock of every active product, and the value of the stock left
   * (each variant's stock × its cost per item). Profit & cash flow and the profit calculator.
   */
  async productEconomics(): Promise<{ products: ProductEconomics[]; stockValue: number }> {
    const rows = await this.prisma.product.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        price: true,
        stock: true,
        images: { orderBy: { position: 'asc' }, take: 1, select: { path: true } },
        variants: { orderBy: { position: 'asc' }, select: { stock: true, costPerItem: true } },
      },
    });
    let stockValue = 0;
    for (const p of rows)
      for (const v of p.variants) stockValue += Math.max(0, v.stock) * (v.costPerItem ?? 0);
    return {
      products: rows.map((p) => ({
        id: p.id,
        name: p.name,
        image: p.images[0]?.path ?? null,
        price: p.price,
        cost: p.variants[0]?.costPerItem ?? null,
        stock: p.stock,
      })),
      stockValue,
    };
  }

  /** Main image per product (order pages show it next to each line). */
  async mainImages(productIds: string[]): Promise<Map<string, string>> {
    const rows = await this.prisma.productImage.findMany({
      where: { productId: { in: [...new Set(productIds)] } },
      orderBy: [{ productId: 'asc' }, { position: 'asc' }],
      distinct: ['productId'],
      select: { productId: true, path: true },
    });
    return new Map(rows.map((r) => [r.productId, r.path]));
  }

  /**
   * Takes the ordered units out of stock inside the order's transaction. The variant is the
   * stock-keeping unit; the product total and sold count move with it (glowy reserve()).
   * Throws when another order took the last units in the meantime.
   */
  async reserve(tx: Prisma.TransactionClient, lines: StockLine[]): Promise<void> {
    for (const line of lines) {
      // pre-order products may go below zero (the shortfall is what to buy in)
      const enough = line.preorder ? {} : { stock: { gte: line.quantity } };
      if (line.variantId) {
        const v = await tx.productVariant.updateMany({
          where: { id: line.variantId, productId: line.productId, ...enough },
          data: { stock: { decrement: line.quantity } },
        });
        if (v.count === 0) throw outOfStock(line.name);
      }
      const p = await tx.product.updateMany({
        where: { id: line.productId, ...enough },
        data: { stock: { decrement: line.quantity }, soldCount: { increment: line.quantity } },
      });
      if (p.count === 0) throw outOfStock(line.name);
    }
  }

  /** Accounts → Suppliers: every product line that can be bought in, with its cost now. */
  async stockChoices(): Promise<StockChoice[]> {
    const rows = await this.prisma.product.findMany({
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        stock: true,
        images: { orderBy: { position: 'asc' }, take: 1, select: { path: true } },
        options: { select: { id: true }, take: 1 },
        variants: {
          orderBy: { position: 'asc' },
          select: { id: true, title: true, stock: true, costPerItem: true },
        },
      },
    });
    return rows.flatMap((p) => {
      const image = p.images[0]?.path ?? null;
      // a product without options sells its single variant (or none)
      if (!p.options.length)
        return [
          {
            productId: p.id,
            variantId: p.variants[0]?.id ?? null,
            name: p.name,
            image,
            costPerItem: p.variants[0]?.costPerItem ?? null,
            stock: p.stock,
          },
        ];
      return p.variants.map((v) => ({
        productId: p.id,
        variantId: v.id,
        name: `${p.name} · ${v.title}`,
        image,
        costPerItem: v.costPerItem,
        stock: v.stock,
      }));
    });
  }

  /**
   * Stock bought in (Accounts → Suppliers): adds the pieces to the variant and the product, and
   * optionally makes the price paid the cost per item.
   */
  async receive(
    tx: Prisma.TransactionClient,
    lines: { productId: string; variantId: string | null; quantity: number; unitCost: number }[],
    { addStock, updateCost }: { addStock: boolean; updateCost: boolean },
  ): Promise<void> {
    for (const l of lines) {
      if (l.variantId && (addStock || updateCost)) {
        await tx.productVariant.updateMany({
          where: { id: l.variantId, productId: l.productId },
          data: {
            ...(addStock ? { stock: { increment: l.quantity } } : {}),
            ...(updateCost ? { costPerItem: l.unitCost } : {}),
          },
        });
      }
      if (addStock) {
        await tx.product.updateMany({
          where: { id: l.productId },
          data: { stock: { increment: l.quantity } },
        });
      }
    }
  }

  /** Names of products and variants (purchase lines keep the name they were bought under). */
  async lineNames(
    lines: { productId: string; variantId: string | null }[],
  ): Promise<Map<string, string>> {
    const products = await this.prisma.product.findMany({
      where: { id: { in: [...new Set(lines.map((l) => l.productId))] } },
      select: {
        id: true,
        name: true,
        options: { select: { id: true }, take: 1 },
        variants: { select: { id: true, title: true } },
      },
    });
    const out = new Map<string, string>();
    for (const l of lines) {
      const p = products.find((x) => x.id === l.productId);
      if (!p) continue;
      const v = l.variantId ? p.variants.find((x) => x.id === l.variantId) : undefined;
      if (l.variantId && !v) continue;
      out.set(
        `${l.productId}:${l.variantId ?? ''}`,
        p.options.length && v ? `${p.name} · ${v.title}` : p.name,
      );
    }
    return out;
  }

  /**
   * Puts a cancelled or returned order's units back in stock (glowy OrderService::transition).
   * Lines whose product was deleted are skipped; the sold count never goes below zero.
   */
  async release(tx: Prisma.TransactionClient, lines: StockLine[]): Promise<void> {
    for (const line of lines) {
      if (line.variantId) {
        await tx.productVariant.updateMany({
          where: { id: line.variantId, productId: line.productId },
          data: { stock: { increment: line.quantity } },
        });
      }
      await tx.$executeRaw`
        UPDATE products
        SET stock = stock + ${line.quantity},
            sold_count = GREATEST(sold_count - ${line.quantity}, 0)
        WHERE id = ${line.productId}::uuid`;
    }
  }
}

const outOfStock = (name: string) =>
  new ConflictException([`Sorry, “${name}” just went out of stock.`]);
