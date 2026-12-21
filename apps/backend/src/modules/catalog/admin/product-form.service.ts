import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  type AdminProductDetail,
  type AdminProductSuggestions,
  PRODUCT_OPTION_DISPLAYS,
  type ProductFaq,
  type ProductOptionDisplay,
} from '@ehans/shared';
import { plainToInstance } from 'class-transformer';
import { validate, type ValidationError } from 'class-validator';
import { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import {
  MAX_PRODUCT_IMAGE_BYTES,
  PRODUCT_VIDEO_PATH,
  PRODUCT_VIDEO_POSTER_PATH,
  type StoredImage,
  type UploadedImage,
  UploadsService,
} from '../../uploads/uploads.service.js';
import { slugify } from './categories-admin.service.js';
import { type ProductBundleInputDto, ProductInputDto } from './dto/product-input.dto.js';
import { videosOf } from '../catalog.mapper.js';
import { sanitizeHtml } from '../../../common/html-sanitizer.js';
import { MediaService } from '../../uploads/media.service.js';

const DEFAULT_TITLE = 'Default Title';
const MAX_IMAGES = 20;
/** The product page shows two video cards (client demo). */
const MAX_VIDEOS = 2;

const blankToNull = (value: string | null | undefined) => {
  const v = value?.trim();
  return v ? v : null;
};

/**
 * Demo "Bundle offers" save rules: at least one bundle, sorted by pieces, one bundle per number
 * of pieces, a buying cost below the sale price, one pre-selected (the first unless chosen).
 */
export function validatedBundles(
  input: Pick<ProductInputDto, 'bundles'> & { maxPerOrder?: number | null },
): ProductBundleInputDto[] {
  const bundles = [...input.bundles].sort((a, b) => a.quantity - b.quantity);
  const errors: string[] = [];
  if (!bundles.length) errors.push('Add at least one bundle with pieces and sale price.');
  bundles.forEach((b, i) => {
    if (i && bundles[i - 1]!.quantity === b.quantity) {
      errors.push(`Two bundles have ${b.quantity} pieces: keep one.`);
    }
  });
  if (bundles.some((b) => b.cost >= b.price)) {
    errors.push('A bundle’s buying cost is higher than its sale price, check the numbers.');
  }
  const biggest = bundles[bundles.length - 1]?.quantity ?? 0;
  if (input.maxPerOrder && biggest > input.maxPerOrder) {
    errors.push(
      `A bundle has ${biggest} pieces but Max per order is ${input.maxPerOrder}: raise Max per order or make the bundle smaller.`,
    );
  }
  if (errors.length) throw new BadRequestException([...new Set(errors)]);
  const chosen = Math.max(
    0,
    bundles.findIndex((b) => b.isDefault),
  );
  return bundles.map((b, i) => Object.assign(b, { isDefault: i === chosen }));
}

function flatten(errors: ValidationError[]): string[] {
  return errors.flatMap((e) => [
    ...Object.values(e.constraints ?? {}),
    ...flatten(e.children ?? []),
  ]);
}

/** Add/edit product (glowy ProductController store/update + ProductVariants::sync). */
const COLOR = /^#[0-9a-f]{6}$/i;
const optionDisplay = (d: string | undefined | null): ProductOptionDisplay =>
  (PRODUCT_OPTION_DISPLAYS as readonly string[]).includes(d ?? '')
    ? (d as ProductOptionDisplay)
    : 'buttons';
/** Only "#rrggbb" colours for the option's own values. */
function optionColors(value: unknown, values: string[]): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).filter(
      (e): e is [string, string] =>
        values.includes(e[0]) && typeof e[1] === 'string' && COLOR.test(e[1]),
    ),
  );
}

@Injectable()
export class ProductFormService {
  private readonly logger = new Logger(ProductFormService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly uploads: UploadsService,
    private readonly media: MediaService,
  ) {}

  /** Parses and validates the JSON form payload like the global ValidationPipe would. */
  async parse(json: string): Promise<ProductInputDto> {
    let raw: unknown;
    try {
      raw = JSON.parse(json);
    } catch {
      throw new BadRequestException(['The form data is not valid JSON.']);
    }
    const input = plainToInstance(ProductInputDto, raw);
    const errors = await validate(input, { whitelist: true, forbidNonWhitelisted: true });
    if (errors.length) throw new BadRequestException([...new Set(flatten(errors))]);
    return input;
  }

  async detail(id: string): Promise<AdminProductDetail> {
    const p = await this.prisma.product.findUnique({
      where: { id },
      include: {
        images: { orderBy: { position: 'asc' }, select: { id: true, path: true } },
        options: { orderBy: { position: 'asc' } },
        variants: { orderBy: { position: 'asc' } },
        collections: { select: { categoryId: true } },
        bundles: { orderBy: { quantity: 'asc' } },
        relations: {
          orderBy: { position: 'asc' },
          select: {
            type: true,
            relatedProduct: {
              select: {
                id: true,
                name: true,
                price: true,
                isActive: true,
                images: { orderBy: { position: 'asc' }, take: 1, select: { path: true } },
              },
            },
          },
        },
        checkoutOffer: {
          select: {
            id: true,
            name: true,
            price: true,
            isActive: true,
            images: { orderBy: { position: 'asc' }, take: 1, select: { path: true } },
          },
        },
        postOffer: {
          select: {
            id: true,
            name: true,
            price: true,
            isActive: true,
            images: { orderBy: { position: 'asc' }, take: 1, select: { path: true } },
          },
        },
      },
    });
    if (!p) throw new NotFoundException('Product not found');
    const crossSells = (type: 'BUY_WITH' | 'UPSELL') =>
      p.relations
        .filter((r) => r.type === type)
        .map(({ relatedProduct: r }) => ({
          id: r.id,
          name: r.name,
          price: r.price,
          isActive: r.isActive,
          image: r.images[0]?.path ?? null,
        }));
    return {
      id: p.id,
      name: p.name,
      slug: p.slug,
      sku: p.sku,
      categoryId: p.categoryId,
      collectionIds: p.collections.map((c) => c.categoryId).filter((c) => c !== p.categoryId),
      brand: p.brand,
      productType: p.productType,
      tags: p.tags,
      shortDescription: p.shortDescription,
      description: p.description,
      isActive: p.isActive,
      isFeatured: p.isFeatured,
      bundlesEnabled: p.bundlesEnabled,
      variantPickerEnabled: p.variantPickerEnabled,
      bundles: p.bundles.map((b) => {
        // older bundles were "N% off": shown as the prices they gave the first variant
        const first = p.variants[0];
        const unit = first?.price ?? p.price;
        const full = unit * b.quantity;
        const was = first?.compareAtPrice ?? p.compareAtPrice;
        return {
          title: b.title,
          quantity: b.quantity,
          price: b.price ?? full - Math.round((full * b.discountPercent) / 100),
          compareAtPrice:
            b.price !== null
              ? b.compareAtPrice
              : was
                ? was * b.quantity
                : b.discountPercent
                  ? full
                  : null,
          cost: b.cost ?? (first?.costPerItem ?? 0) * b.quantity,
          badge: b.badge,
          perPieceText: b.perPieceText,
          image: b.image,
          freeDelivery: b.freeDelivery,
          isDefault: b.isDefault,
        };
      }),
      metaTitle: p.metaTitle,
      metaDescription: p.metaDescription,
      buyWith: crossSells('BUY_WITH'),
      upsells: crossSells('UPSELL'),
      checkoutOffer: p.checkoutOffer
        ? {
            id: p.checkoutOffer.id,
            name: p.checkoutOffer.name,
            price: p.checkoutOffer.price,
            isActive: p.checkoutOffer.isActive,
            image: p.checkoutOffer.images[0]?.path ?? null,
          }
        : null,
      checkoutOfferPercent: p.checkoutOfferPercent,
      checkoutOfferNote: p.checkoutOfferNote,
      postOffer: p.postOffer
        ? {
            id: p.postOffer.id,
            name: p.postOffer.name,
            price: p.postOffer.price,
            isActive: p.postOffer.isActive,
            image: p.postOffer.images[0]?.path ?? null,
          }
        : null,
      postOfferPercent: p.postOfferPercent,
      buyWithTitle: p.buyWithTitle,
      upsellTitle: p.upsellTitle,
      isDraft: p.isDraft,
      lowStockAlert: p.lowStockAlert,
      maxPerOrder: p.maxPerOrder,
      allowPreorder: p.allowPreorder,
      faqs: Array.isArray(p.faqs) ? (p.faqs as unknown as ProductFaq[]) : [],
      faqSource: p.faqSource === 'custom' ? 'custom' : 'default',
      videos: videosOf(p.videos),
      focusKeyword: p.focusKeyword,
      imageAlt: p.imageAlt,
      soldCount: p.soldCount,
      stock: p.stock,
      images: p.images,
      options: p.options.map((o) => ({
        name: o.name,
        values: o.values,
        display: optionDisplay(o.display),
        colors: optionColors(o.swatches, o.values),
      })),
      variants: p.variants.length
        ? p.variants.map((v) => ({
            id: v.id,
            options: [v.option1, v.option2, v.option3].filter((x): x is string => x !== null),
            price: v.price,
            compareAtPrice: v.compareAtPrice,
            costPerItem: v.costPerItem,
            sku: v.sku,
            barcode: v.barcode,
            stock: v.stock,
            weightGrams: v.weightGrams,
            imageId: v.imageId,
          }))
        : // imported products without variant rows: show the product's own price/stock
          [
            {
              id: '',
              options: [],
              price: p.price,
              compareAtPrice: p.compareAtPrice,
              costPerItem: null,
              sku: null,
              barcode: null,
              stock: p.stock,
              weightGrams: null,
              imageId: null,
            },
          ],
    };
  }

  async suggestions(): Promise<AdminProductSuggestions> {
    const [brands, types, tagRows, count] = await Promise.all([
      this.prisma.product.findMany({
        where: { brand: { not: null } },
        distinct: ['brand'],
        orderBy: { brand: 'asc' },
        select: { brand: true },
      }),
      this.prisma.product.findMany({
        where: { productType: { not: null } },
        distinct: ['productType'],
        orderBy: { productType: 'asc' },
        select: { productType: true },
      }),
      this.prisma.product.findMany({ select: { tags: true } }),
      this.prisma.product.count(),
    ]);
    return {
      brands: brands.map((b) => b.brand!),
      types: types.map((t) => t.productType!),
      tags: [...new Set(tagRows.flatMap((r) => r.tags))].sort().slice(0, 500),
      nextSku: `EHM-${String(count + 1001).padStart(5, '0')}`,
    };
  }

  /**
   * Shopify's "Duplicate": a copy named "<name> (copy)" as a Draft with its own URL and SKU, the
   * same photos (same files), options, variants, bundles, collections, cross-sells, offers, FAQs and
   * videos. Stock starts at 0 (the copy is not more goods on the shelf); variant SKUs/barcodes are
   * left empty; reviews, orders and the sold count are not copied.
   */
  async duplicate(id: string): Promise<{ id: string }> {
    const p = await this.prisma.product.findUnique({
      where: { id },
      include: {
        images: { orderBy: { position: 'asc' } },
        options: { orderBy: { position: 'asc' } },
        variants: { orderBy: { position: 'asc' } },
        bundles: { orderBy: { quantity: 'asc' } },
        relations: { orderBy: { position: 'asc' } },
        collections: true,
      },
    });
    if (!p) throw new NotFoundException('Product not found');

    const base = slugify(`${p.slug}-copy`) || 'product-copy';
    let slug = base;
    for (let n = 2; await this.prisma.product.count({ where: { slug } }); n++)
      slug = `${base}-${n}`;
    let number = (await this.prisma.product.count()) + 1001;
    const skuOf = (n: number) => `EHM-${String(n).padStart(5, '0')}`;
    while (await this.prisma.product.count({ where: { sku: skuOf(number) } })) number++;
    const json = (v: Prisma.JsonValue | null) =>
      v === null ? Prisma.DbNull : (v as Prisma.InputJsonValue);

    const copyId = await this.prisma.$transaction(async (tx) => {
      const copy = await tx.product.create({
        data: {
          categoryId: p.categoryId,
          name: `${p.name} (copy)`,
          slug,
          sku: skuOf(number),
          brand: p.brand,
          productType: p.productType,
          tags: p.tags,
          shortDescription: p.shortDescription,
          description: p.description,
          specifications: json(p.specifications),
          price: p.price,
          compareAtPrice: p.compareAtPrice,
          stock: 0,
          isFeatured: false,
          buyWithTitle: p.buyWithTitle,
          upsellTitle: p.upsellTitle,
          bundlesEnabled: p.bundlesEnabled,
          variantPickerEnabled: p.variantPickerEnabled,
          isActive: false,
          isDraft: true,
          metaTitle: p.metaTitle,
          metaDescription: p.metaDescription,
          lowStockAlert: p.lowStockAlert,
          maxPerOrder: p.maxPerOrder,
          allowPreorder: p.allowPreorder,
          faqs: json(p.faqs),
          faqSource: p.faqSource,
          videoUrl: p.videoUrl,
          videos: json(p.videos),
          focusKeyword: p.focusKeyword,
          imageAlt: p.imageAlt,
          checkoutOfferId: p.checkoutOfferId,
          checkoutOfferPercent: p.checkoutOfferPercent,
          checkoutOfferNote: p.checkoutOfferNote,
          postOfferId: p.postOfferId,
          postOfferPercent: p.postOfferPercent,
        },
        select: { id: true },
      });
      // the same files; each variant keeps its photo
      const imageIds = new Map<string, string>();
      for (const img of p.images) {
        const made = await tx.productImage.create({
          data: {
            productId: copy.id,
            path: img.path,
            alt: img.alt,
            width: img.width,
            height: img.height,
            position: img.position,
          },
          select: { id: true },
        });
        imageIds.set(img.id, made.id);
      }
      if (p.options.length) {
        await tx.productOption.createMany({
          data: p.options.map((o) => ({
            productId: copy.id,
            name: o.name,
            position: o.position,
            values: o.values,
            swatches: json(o.swatches),
            display: o.display,
          })),
        });
      }
      if (p.variants.length) {
        await tx.productVariant.createMany({
          data: p.variants.map((v) => ({
            productId: copy.id,
            imageId: v.imageId ? (imageIds.get(v.imageId) ?? null) : null,
            title: v.title,
            option1: v.option1,
            option2: v.option2,
            option3: v.option3,
            price: v.price,
            compareAtPrice: v.compareAtPrice,
            costPerItem: v.costPerItem,
            stock: 0,
            weightGrams: v.weightGrams,
            position: v.position,
          })),
        });
      }
      if (p.bundles.length) {
        await tx.productBundle.createMany({
          data: p.bundles.map((b) => ({
            productId: copy.id,
            quantity: b.quantity,
            title: b.title,
            discountPercent: b.discountPercent,
            price: b.price,
            compareAtPrice: b.compareAtPrice,
            cost: b.cost,
            perPieceText: b.perPieceText,
            image: b.image,
            badge: b.badge,
            freeDelivery: b.freeDelivery,
            isDefault: b.isDefault,
          })),
        });
      }
      if (p.relations.length) {
        await tx.productRelation.createMany({
          data: p.relations.map((r) => ({
            productId: copy.id,
            relatedProductId: r.relatedProductId,
            type: r.type,
            position: r.position,
          })),
        });
      }
      // listed in the same collections, after their current products
      for (const c of p.collections) {
        const last = await tx.productCategory.aggregate({
          where: { categoryId: c.categoryId },
          _max: { position: true },
        });
        await tx.productCategory.create({
          data: {
            productId: copy.id,
            categoryId: c.categoryId,
            position: (last._max.position ?? 0) + 1,
          },
        });
      }
      return copy.id;
    });
    this.logger.log('product duplicated', { productId: id, copyId });
    return { id: copyId };
  }

  async create(input: ProductInputDto, files: UploadedImage[]): Promise<{ id: string }> {
    return this.save(null, input, files);
  }

  async update(
    id: string,
    input: ProductInputDto,
    files: UploadedImage[],
  ): Promise<{ id: string }> {
    return this.save(id, input, files);
  }

  private async save(
    id: string | null,
    input: ProductInputDto,
    files: UploadedImage[],
  ): Promise<{ id: string }> {
    const current = id
      ? await this.prisma.product.findUnique({
          where: { id },
          select: {
            id: true,
            sku: true,
            videos: true,
            images: { select: { id: true, path: true } },
          },
        })
      : null;
    if (id && !current) throw new NotFoundException('Product not found');

    const { options, variants } = this.validatedVariants(input);
    const bundles = input.bundlesEnabled ? validatedBundles(input) : null;
    // demo "Sell as bundles": a product without options takes its price from the first bundle
    const firstBundle = bundles?.[0];
    if (firstBundle && !options.length && variants[0]) {
      const per = (n: number) => Math.round(n / firstBundle.quantity);
      variants[0].price = per(firstBundle.price);
      variants[0].compareAtPrice = firstBundle.compareAtPrice
        ? per(firstBundle.compareAtPrice)
        : null;
      variants[0].costPerItem = per(firstBundle.cost);
    }
    const slug = slugify(input.slug || input.name);
    if (!slug) throw new BadRequestException(['The URL handle is required.']);
    const sku = blankToNull(input.sku) ?? current?.sku ?? (await this.suggestions()).nextSku;
    await this.assertUnique(id, slug, sku, input.categoryId, input.collectionIds);

    await this.assertCrossSells(id, input.buyWithIds, input.upsellIds);
    const checkoutOfferId = input.checkoutOfferId ?? null;
    if (checkoutOfferId) {
      if (checkoutOfferId === id) {
        throw new BadRequestException(['A product cannot be its own checkout offer.']);
      }
      if (!(await this.prisma.product.count({ where: { id: checkoutOfferId } }))) {
        throw new BadRequestException(['The checkout offer product no longer exists.']);
      }
    }
    const postOfferId = input.postOfferId ?? null;
    if (postOfferId) {
      if (postOfferId === id) {
        throw new BadRequestException(['A product cannot be its own thank-you offer.']);
      }
      if (!(await this.prisma.product.count({ where: { id: postOfferId } }))) {
        throw new BadRequestException(['The thank-you offer product no longer exists.']);
      }
    }
    // one entry per uploaded video, each with an uploaded cover or none
    const videos = input.videos
      .filter((v, i, all) => all.findIndex((x) => x.src === v.src) === i)
      .map((v) => ({ src: v.src, poster: v.poster || null }));
    if (
      videos.length > MAX_VIDEOS ||
      videos.some(
        (v) =>
          !PRODUCT_VIDEO_PATH.test(v.src) ||
          (v.poster !== null && !PRODUCT_VIDEO_POSTER_PATH.test(v.poster)),
      )
    ) {
      throw new BadRequestException([`Add at most ${MAX_VIDEOS} uploaded videos.`]);
    }

    const remove = new Set(input.removeImages);
    const keptImages = (current?.images ?? []).filter((i) => !remove.has(i.id));
    // chosen from Content → Files: only images it knows, each once, not already on the product
    const library = (await this.media.images([...new Set(input.libraryImages ?? [])])).filter(
      (img) => !keptImages.some((k) => k.path === img.path),
    );
    // bundle pictures: the product's own photos, else files Content → Files knows
    const ownPaths = new Set([...keptImages, ...library].map((i) => i.path));
    await this.media.images([
      ...new Set(
        (bundles ?? []).flatMap((b) => (b.image && !ownPaths.has(b.image) ? [b.image] : [])),
      ),
    ]);
    if (keptImages.length + files.length + library.length > MAX_IMAGES) {
      throw new BadRequestException([`A product can have at most ${MAX_IMAGES} images.`]);
    }

    // store new files first; if anything below fails they are removed again
    const stored: StoredImage[] = [];
    try {
      for (const file of files) {
        stored.push(await this.uploads.storeImage(file, 'products', MAX_PRODUCT_IMAGE_BYTES));
      }
    } catch (error) {
      await Promise.all(stored.map((s) => this.uploads.delete(s.path)));
      throw error;
    }

    const cheapest = [...variants].sort((a, b) => a.price - b.price)[0]!;
    const data = {
      name: input.name.trim(),
      slug,
      sku,
      categoryId: input.categoryId,
      brand: blankToNull(input.brand),
      productType: blankToNull(input.productType),
      tags: [...new Set(input.tags.map((t) => t.trim()).filter(Boolean))],
      shortDescription: blankToNull(input.shortDescription),
      description: sanitizeHtml(input.description),
      isActive: input.isActive,
      isFeatured: input.isFeatured,
      bundlesEnabled: input.bundlesEnabled,
      variantPickerEnabled: input.variantPickerEnabled,
      metaTitle: blankToNull(input.metaTitle),
      metaDescription: blankToNull(input.metaDescription),
      buyWithTitle: blankToNull(input.buyWithTitle),
      upsellTitle: blankToNull(input.upsellTitle),
      checkoutOfferId,
      checkoutOfferPercent: input.checkoutOfferPercent ?? null,
      checkoutOfferNote: blankToNull(input.checkoutOfferNote),
      postOfferId,
      postOfferPercent: input.postOfferPercent ?? null,
      // a draft is never live
      isDraft: !input.isActive && input.isDraft,
      lowStockAlert: input.lowStockAlert,
      maxPerOrder: input.maxPerOrder,
      allowPreorder: input.allowPreorder,
      faqs: input.faqs
        .map((f) => ({ question: f.question.trim(), answer: f.answer.trim() }))
        .filter((f) => f.question && f.answer),
      faqSource: input.faqSource,
      focusKeyword: blankToNull(input.focusKeyword),
      imageAlt: blankToNull(input.imageAlt),
      videos,
      price: cheapest.price,
      compareAtPrice:
        cheapest.compareAtPrice && cheapest.compareAtPrice > cheapest.price
          ? cheapest.compareAtPrice
          : null,
      stock: variants.reduce((n, v) => n + v.stock, 0),
    };

    let productId: string;
    try {
      productId = await this.prisma.$transaction(async (tx) => {
        const product = current
          ? await tx.product.update({ where: { id: current.id }, data, select: { id: true } })
          : await tx.product.create({ data, select: { id: true } });
        await this.syncImages(
          tx,
          product.id,
          input.imageOrder,
          remove,
          [...stored, ...library],
          data.name,
        );
        await this.syncVariants(tx, product.id, options, variants);
        await this.syncCollections(tx, product.id, input.categoryId, input.collectionIds);
        await this.syncCrossSells(tx, product.id, input.buyWithIds, input.upsellIds);
        // switched off: the bundles are kept (hidden) for when they are switched on again
        if (bundles) await this.syncBundles(tx, product.id, bundles);
        return product.id;
      });
    } catch (error) {
      await Promise.all(stored.map((s) => this.uploads.delete(s.path)));
      throw error;
    }

    // removed images, videos and covers stay in Content → Files (they may be used elsewhere)
    this.logger.log(current ? 'product updated' : 'product created', { productId });
    return { id: productId };
  }

  /** glowy option/variant rules: distinct names and values, one variant per valid combination. */
  private validatedVariants(input: ProductInputDto) {
    const options = input.options.map((o) => {
      const values = o.values.map((v) => v.trim());
      const display = optionDisplay(o.display);
      return {
        name: o.name.trim(),
        values,
        display,
        colors: display === 'color' ? optionColors(o.colors ?? null, values) : {},
      };
    });
    const errors: string[] = [];
    const lower = (s: string) => s.toLocaleLowerCase();
    if (new Set(options.map((o) => lower(o.name))).size !== options.length) {
      errors.push('Option names must be different.');
    }
    for (const o of options) {
      if (!o.name) errors.push('Each option needs a name.');
      if (o.values.some((v) => !v)) errors.push(`Values of “${o.name}” cannot be empty.`);
      if (new Set(o.values.map(lower)).size !== o.values.length) {
        errors.push(`Values of “${o.name}” must be different.`);
      }
    }
    let variants = input.variants;
    if (!options.length) {
      variants = variants.slice(0, 1).map((v) => Object.assign(v, { options: [] }));
    } else {
      const seen = new Set<string>();
      for (const v of variants) {
        const valid =
          v.options.length === options.length &&
          v.options.every((value, i) => options[i]!.values.includes(value));
        if (!valid) errors.push('A variant does not match the product options.');
        const key = v.options.join(' / ');
        if (seen.has(key)) errors.push(`The variant “${key}” is listed twice.`);
        seen.add(key);
      }
    }
    if (errors.length) throw new BadRequestException([...new Set(errors)]);
    return { options, variants };
  }

  private async assertUnique(
    id: string | null,
    slug: string,
    sku: string,
    categoryId: string,
    collectionIds: string[],
  ): Promise<void> {
    const errors: string[] = [];
    const [bySlug, bySku, categories] = await Promise.all([
      this.prisma.product.findUnique({ where: { slug }, select: { id: true } }),
      this.prisma.product.findUnique({ where: { sku }, select: { id: true } }),
      this.prisma.category.count({
        where: { id: { in: [...new Set([categoryId, ...collectionIds])] } },
      }),
    ]);
    if (bySlug && bySlug.id !== id) errors.push('The URL handle has already been taken.');
    if (bySku && bySku.id !== id) errors.push('The product code has already been taken.');
    if (categories !== new Set([categoryId, ...collectionIds]).size) {
      errors.push('Choose an existing category and collections.');
    }
    if (errors.length) throw new BadRequestException(errors);
  }

  /** Remove ticked images, apply the dragged order, then append new uploads (glowy syncMedia). */
  private async syncImages(
    tx: Prisma.TransactionClient,
    productId: string,
    order: string[],
    remove: Set<string>,
    stored: StoredImage[],
    alt: string,
  ): Promise<void> {
    if (remove.size) {
      await tx.productImage.deleteMany({ where: { productId, id: { in: [...remove] } } });
    }
    const existing = await tx.productImage.findMany({
      where: { productId },
      orderBy: { position: 'asc' },
      select: { id: true },
    });
    const ids = existing.map((i) => i.id);
    const ordered = [
      ...order.filter((i) => ids.includes(i)),
      ...ids.filter((i) => !order.includes(i)),
    ];
    for (const [position, imageId] of ordered.entries()) {
      await tx.productImage.update({ where: { id: imageId }, data: { position } });
    }
    let position = ordered.length;
    for (const s of stored) {
      await tx.productImage.create({
        data: {
          productId,
          path: s.path,
          width: s.width,
          height: s.height,
          alt,
          position: position++,
        },
      });
    }
  }

  /** ProductVariants::sync: rewrite options, then update/create/delete variants (ids are kept). */
  private async syncVariants(
    tx: Prisma.TransactionClient,
    productId: string,
    options: {
      name: string;
      values: string[];
      display: ProductOptionDisplay;
      colors: Record<string, string>;
    }[],
    variants: ProductInputDto['variants'],
  ): Promise<void> {
    await tx.productOption.deleteMany({ where: { productId } });
    if (options.length) {
      await tx.productOption.createMany({
        data: options.map((o, i) => ({
          productId,
          name: o.name,
          values: o.values,
          position: i + 1,
          display: o.display,
          swatches: Object.keys(o.colors).length ? o.colors : Prisma.DbNull,
        })),
      });
    }
    const [existing, images] = await Promise.all([
      tx.productVariant.findMany({ where: { productId }, orderBy: { position: 'asc' } }),
      tx.productImage.findMany({ where: { productId }, select: { id: true, path: true } }),
    ]);
    const imageIds = new Set(images.map((i) => i.id));
    // a photo picked for the variant that joined the product in this save is known by its path
    const imageOf = (v: { imageId: string | null; imagePath?: string | null }) =>
      v.imageId && imageIds.has(v.imageId)
        ? v.imageId
        : v.imagePath
          ? (images.find((i) => i.path === v.imagePath)?.id ?? null)
          : null;
    const kept: string[] = [];
    for (const [index, v] of variants.entries()) {
      const values = v.options;
      const match =
        existing.find((e) => e.id === v.id && !kept.includes(e.id)) ??
        existing.find(
          (e) =>
            !kept.includes(e.id) &&
            JSON.stringify([e.option1, e.option2, e.option3].filter((x) => x !== null)) ===
              JSON.stringify(values),
        ) ??
        (options.length === 0 ? existing.find((e) => !kept.includes(e.id)) : undefined);
      const attributes = {
        title: values.length ? values.join(' / ') : DEFAULT_TITLE,
        option1: values[0] ?? null,
        option2: values[1] ?? null,
        option3: values[2] ?? null,
        price: v.price,
        compareAtPrice: v.compareAtPrice ?? null,
        costPerItem: v.costPerItem ?? null,
        sku: blankToNull(v.sku),
        barcode: blankToNull(v.barcode),
        stock: v.stock,
        weightGrams: v.weightGrams ?? null,
        imageId: imageOf(v),
        position: index + 1,
      };
      if (match) {
        await tx.productVariant.update({ where: { id: match.id }, data: attributes });
        kept.push(match.id);
      } else {
        kept.push((await tx.productVariant.create({ data: { productId, ...attributes } })).id);
      }
    }
    await tx.productVariant.deleteMany({ where: { productId, id: { notIn: kept } } });
  }

  /** Cross-sells must be other, existing products, each listed once per section. */
  private async assertCrossSells(
    id: string | null,
    buyWith: string[],
    upsells: string[],
  ): Promise<void> {
    const errors: string[] = [];
    for (const [label, ids] of [
      ['Buy it with', buyWith],
      ['Complete your …', upsells],
    ] as const) {
      if (new Set(ids).size !== ids.length) errors.push(`“${label}” lists a product twice.`);
      if (id && ids.includes(id)) errors.push(`A product cannot be its own “${label}” product.`);
    }
    const all = [...new Set([...buyWith, ...upsells])];
    if (
      all.length &&
      (await this.prisma.product.count({ where: { id: { in: all } } })) !== all.length
    ) {
      errors.push('A cross-sell product no longer exists.');
    }
    if (errors.length) throw new BadRequestException(errors);
  }

  /** Rewrites the product page "Buy it with" and "Complete your …" lists in the chosen order. */
  private async syncCrossSells(
    tx: Prisma.TransactionClient,
    productId: string,
    buyWith: string[],
    upsells: string[],
  ): Promise<void> {
    await tx.productRelation.deleteMany({ where: { productId } });
    const rows = [
      ...buyWith.map((relatedProductId, position) => ({
        productId,
        relatedProductId,
        type: 'BUY_WITH' as const,
        position,
      })),
      ...upsells.map((relatedProductId, position) => ({
        productId,
        relatedProductId,
        type: 'UPSELL' as const,
        position,
      })),
    ];
    if (rows.length) await tx.productRelation.createMany({ data: rows });
  }

  private async syncBundles(
    tx: Prisma.TransactionClient,
    productId: string,
    bundles: ProductBundleInputDto[],
  ): Promise<void> {
    await tx.productBundle.deleteMany({ where: { productId } });
    await tx.productBundle.createMany({
      data: bundles.map((b) => ({
        productId,
        quantity: b.quantity,
        title: b.title.trim() || (b.quantity > 1 ? `${b.quantity} pieces` : 'Single piece'),
        discountPercent: 0,
        price: b.price,
        compareAtPrice: b.compareAtPrice && b.compareAtPrice > b.price ? b.compareAtPrice : null,
        cost: b.cost,
        perPieceText: blankToNull(b.perPieceText),
        image: b.image || null,
        badge: blankToNull(b.badge),
        freeDelivery: b.freeDelivery,
        isDefault: b.isDefault,
      })),
    });
  }

  /** Category + extra collections; existing memberships keep their collection position. */
  private async syncCollections(
    tx: Prisma.TransactionClient,
    productId: string,
    categoryId: string,
    collectionIds: string[],
  ): Promise<void> {
    const wanted = [...new Set([categoryId, ...collectionIds])];
    await tx.productCategory.deleteMany({ where: { productId, categoryId: { notIn: wanted } } });
    const existing = await tx.productCategory.findMany({
      where: { productId },
      select: { categoryId: true },
    });
    for (const id of wanted.filter((c) => !existing.some((e) => e.categoryId === c))) {
      const last = await tx.productCategory.aggregate({
        where: { categoryId: id },
        _max: { position: true },
      });
      await tx.productCategory.create({
        data: { productId, categoryId: id, position: (last._max.position ?? -1) + 1 },
      });
    }
  }
}
