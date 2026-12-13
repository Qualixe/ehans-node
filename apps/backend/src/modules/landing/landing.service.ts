import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type {
  AdminLandingPage,
  AdminUser,
  LandingFaq,
  LandingStatus,
  LandingUpsell,
  ProductDetail,
  PublicLandingPage,
} from '@ehans/shared';
import { cleanPackNotes, LANDING_CHECKOUT_SHORTCODE } from '@ehans/shared';
import { sanitizeHtml } from '../../common/html-sanitizer.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CatalogService } from '../catalog/catalog.service.js';
import { type UploadedImage, UploadsService } from '../uploads/uploads.service.js';
import type { LandingPageDto } from './dto/landing.dto.js';

const include = {
  product: {
    select: {
      id: true,
      name: true,
      slug: true,
      isActive: true,
      images: { orderBy: { position: 'asc' }, take: 1, select: { path: true } },
    },
  },
} as const;
type Row = Prisma.LandingPageGetPayload<{ include: typeof include }>;

const faqsOf = (value: Prisma.JsonValue): LandingFaq[] =>
  Array.isArray(value)
    ? value.filter(
        (f): f is { question: string; answer: string } =>
          !!f && typeof f === 'object' && 'question' in f && 'answer' in f,
      )
    : [];

/** The product as the landing page sells it: the offer price everywhere, no Bundle & Save. */
export function withOffer(
  product: ProductDetail,
  offerPrice: number | null,
  regularPrice: number | null,
): ProductDetail {
  const price = offerPrice ?? product.price;
  const was = regularPrice && regularPrice > price ? regularPrice : null;
  if (offerPrice === null && was === null) return product;
  return {
    ...product,
    price,
    compareAtPrice: was ?? (offerPrice === null ? product.compareAtPrice : null),
    discountPercent: was ? Math.round((1 - price / was) * 100) : product.discountPercent,
    variants: product.variants.map((v) => ({
      ...v,
      price: offerPrice ?? v.price,
      compareAtPrice: was ?? (offerPrice === null ? v.compareAtPrice : null),
    })),
    // the offer price replaces the bundle tiers (checkout does the same)
    bundles: offerPrice === null ? product.bundles : [],
  };
}

/**
 * Landing pages: single-product sales pages for ads (/lp/<slug>), like the order-panel demo:
 * offer price, offer line, upsell add-on, video, countdown, reviews and WhatsApp switches,
 * Live / Draft / Paused. Exported so checkout can check the page and apply its offer price.
 */
@Injectable()
export class LandingService {
  private readonly logger = new Logger(LandingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogService,
    private readonly uploads: UploadsService,
  ) {}

  // ---------------------------------------------------------------- public

  async publicPage(slug: string): Promise<PublicLandingPage> {
    const page = await this.prisma.landingPage.findUnique({ where: { slug } });
    if (!page || page.status !== 'live' || !page.productId) {
      throw new NotFoundException('Page not found');
    }
    const product = await this.catalog.productById(page.productId);
    if (!product) throw new NotFoundException('Page not found');
    return {
      id: page.id,
      slug: page.slug,
      title: page.title,
      headline: page.headline,
      subheadline: page.subheadline,
      bodyHtml: page.bodyHtml,
      highlights: page.highlights,
      faqs: faqsOf(page.faqs),
      ctaText: page.ctaText,
      heroImage: page.heroImage,
      metaDescription: page.metaDescription,
      offerText: page.offerText,
      videoUrl: page.videoUrl,
      showCountdown: page.showCountdown,
      showReviews: page.showReviews,
      showWhatsapp: page.showWhatsapp,
      upsell: await this.upsellOf(page.upsellProductId, page.productId),
      packNotes: cleanPackNotes(page.packNotes),
      customHtml: page.customHtml,
      reviews: page.showReviews ? await this.catalog.approvedReviews(page.productId) : [],
      // Bundle & Save on: the product as it is (its bundle prices); else the page's one price
      product: page.showBundles ? product : withOffer(product, page.offerPrice, page.regularPrice),
    };
  }

  /** One page view (the storefront sends it once per browser session). */
  async addView(slug: string): Promise<void> {
    await this.prisma.landingPage.updateMany({
      where: { slug, status: 'live' },
      data: { visits: { increment: 1 } },
    });
  }

  /** Checkout: the id of a live landing page, else null (the order is then a plain web order). */
  async liveId(id: string | null | undefined): Promise<string | null> {
    return (await this.offer(id))?.id ?? null;
  }

  /** Checkout: a live page's product and offer price (null price = catalog price). */
  async offer(
    id: string | null | undefined,
  ): Promise<{ id: string; productId: string | null; offerPrice: number | null } | null> {
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return null;
    const page = await this.prisma.landingPage.findUnique({
      where: { id },
      select: { id: true, status: true, productId: true, offerPrice: true, showBundles: true },
    });
    return page?.status === 'live'
      ? {
          id: page.id,
          productId: page.productId,
          // Bundle & Save pages are priced by the bundles, not one offer price
          offerPrice: page.showBundles ? null : page.offerPrice,
        }
      : null;
  }

  // ---------------------------------------------------------------- admin

  async list(): Promise<AdminLandingPage[]> {
    const rows = await this.prisma.landingPage.findMany({
      include,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(toAdmin);
  }

  async get(id: string): Promise<AdminLandingPage> {
    const row = await this.prisma.landingPage.findUnique({ where: { id }, include });
    if (!row) throw new NotFoundException('Landing page not found');
    return toAdmin(row);
  }

  products() {
    return this.catalog.productChoices();
  }

  async create(
    input: LandingPageDto,
    image: UploadedImage | undefined,
    admin: AdminUser,
  ): Promise<AdminLandingPage> {
    await this.checkProducts(input);
    const heroImage = image ? (await this.uploads.storeImage(image, 'landing')).path : null;
    const row = await this.prisma.landingPage
      .create({ data: { ...this.data(input), heroImage }, include })
      .catch(async (error: unknown) => {
        await this.uploads.delete(heroImage);
        return duplicateSlug(error);
      });
    this.logger.log('landing page created', { landingPageId: row.id, staffId: admin.id });
    return toAdmin(row);
  }

  async update(
    id: string,
    input: LandingPageDto,
    image: UploadedImage | undefined,
    admin: AdminUser,
  ): Promise<AdminLandingPage> {
    const current = await this.prisma.landingPage.findUnique({
      where: { id },
      select: { heroImage: true },
    });
    if (!current) throw new NotFoundException('Landing page not found');
    await this.checkProducts(input);
    const uploaded = image ? (await this.uploads.storeImage(image, 'landing')).path : null;
    const heroImage = uploaded ?? (input.removeHeroImage ? null : current.heroImage);
    const row = await this.prisma.landingPage
      .update({ where: { id }, data: { ...this.data(input), heroImage }, include })
      .catch(async (error: unknown) => {
        await this.uploads.delete(uploaded);
        return duplicateSlug(error);
      });
    // the old file stays in Content → Files (it may be used elsewhere)
    this.logger.log('landing page updated', { landingPageId: id, staffId: admin.id });
    return toAdmin(row);
  }

  /** Card buttons Publish / Pause. */
  async setStatus(id: string, status: LandingStatus, admin: AdminUser): Promise<AdminLandingPage> {
    const row = await this.prisma.landingPage
      .update({ where: { id }, data: { status, isActive: status === 'live' }, include })
      .catch(notFound);
    this.logger.log('landing page status', { landingPageId: id, status, staffId: admin.id });
    return toAdmin(row);
  }

  /** A copy as a draft at "<slug>-copy" (then -copy-2 …), with no views. */
  async duplicate(id: string, admin: AdminUser): Promise<AdminLandingPage> {
    const src = await this.prisma.landingPage.findUnique({ where: { id } });
    if (!src) throw new NotFoundException('Landing page not found');
    const base = `${src.slug.slice(0, 70)}-copy`;
    let slug = base;
    for (let n = 2; await this.prisma.landingPage.findUnique({ where: { slug } }); n++) {
      slug = `${base}-${n}`;
    }
    const row = await this.prisma.landingPage.create({
      data: {
        slug,
        title: `${src.title.slice(0, 112)} (copy)`,
        productId: src.productId,
        headline: src.headline,
        subheadline: src.subheadline,
        // the hero image file belongs to the original; the copy uses the product photo
        heroImage: null,
        bodyHtml: src.bodyHtml,
        highlights: src.highlights,
        faqs: src.faqs ?? [],
        ctaText: src.ctaText,
        metaDescription: src.metaDescription,
        status: 'draft',
        isActive: false,
        offerPrice: src.offerPrice,
        regularPrice: src.regularPrice,
        offerText: src.offerText,
        upsellProductId: src.upsellProductId,
        videoUrl: src.videoUrl,
        showCountdown: src.showCountdown,
        showReviews: src.showReviews,
        showWhatsapp: src.showWhatsapp,
        showBundles: src.showBundles,
        packNotes: cleanPackNotes(src.packNotes),
        customHtml: src.customHtml,
      },
      include,
    });
    this.logger.log('landing page duplicated', {
      landingPageId: row.id,
      from: id,
      staffId: admin.id,
    });
    return toAdmin(row);
  }

  /** Orders keep their history (their landing page link becomes empty). */
  async remove(id: string, admin: AdminUser): Promise<void> {
    // its picture stays in Content → Files
    await this.prisma.landingPage.delete({ where: { id }, select: { id: true } }).catch(notFound);
    this.logger.log('landing page deleted', { landingPageId: id, staffId: admin.id });
  }

  // ---------------------------------------------------------------- helpers

  /** The order-form add-on: in stock, not the page's own product. */
  private async upsellOf(
    upsellId: string | null,
    productId: string,
  ): Promise<LandingUpsell | null> {
    if (!upsellId || upsellId === productId) return null;
    const p = await this.catalog.productById(upsellId);
    if (!p) return null;
    const variant = p.options.length ? p.variants.find((v) => v.stock > 0) : undefined;
    if (p.options.length ? !variant : p.stock <= 0) return null;
    const price = variant?.price ?? p.price;
    const was = (variant ? variant.compareAtPrice : p.compareAtPrice) ?? null;
    return {
      productId: p.id,
      variantId: variant?.id ?? null,
      name: variant ? `${p.name} (${variant.title})` : p.name,
      price,
      compareAtPrice: was !== null && was > price ? was : null,
      image: variant?.imageUrl ?? p.images[0]?.url ?? null,
    };
  }

  private async checkProducts(input: LandingPageDto): Promise<void> {
    if (input.customHtml && !input.customHtml.includes(LANDING_CHECKOUT_SHORTCODE)) {
      throw new BadRequestException([
        `Put ${LANDING_CHECKOUT_SHORTCODE} in your HTML where the order form should go.`,
      ]);
    }
    const ids = new Set((await this.catalog.productChoices()).map((p) => p.id));
    if (!ids.has(input.productId)) throw new BadRequestException(['Choose the product to sell.']);
    if (input.upsellProductId && !ids.has(input.upsellProductId)) {
      throw new BadRequestException(['Choose the upsell product again.']);
    }
    if (input.upsellProductId === input.productId) {
      throw new BadRequestException(['The upsell must be a different product.']);
    }
  }

  private data(input: LandingPageDto) {
    return {
      title: input.title,
      slug: input.slug,
      productId: input.productId,
      headline: input.headline,
      subheadline: input.subheadline ?? null,
      bodyHtml: sanitizeHtml(input.bodyHtml),
      highlights: input.highlights.map((h) => h.trim()).filter(Boolean),
      faqs: input.faqs.map((f) => ({ question: f.question, answer: f.answer })),
      ctaText: input.ctaText,
      metaDescription: input.metaDescription ?? null,
      status: input.status,
      isActive: input.status === 'live',
      offerPrice: input.offerPrice ?? null,
      regularPrice: input.regularPrice ?? null,
      offerText: input.offerText ?? null,
      upsellProductId: input.upsellProductId ?? null,
      videoUrl: input.videoUrl ?? null,
      showCountdown: input.showCountdown,
      showReviews: input.showReviews,
      showWhatsapp: input.showWhatsapp,
      showBundles: input.showBundles,
      // left out of the form = keep the saved texts
      ...(input.packNotes === undefined ? {} : { packNotes: cleanPackNotes(input.packNotes) }),
      customHtml: input.customHtml ?? null,
    };
  }
}

function toAdmin(r: Row): AdminLandingPage {
  return {
    id: r.id,
    title: r.title,
    slug: r.slug,
    productId: r.productId ?? '',
    headline: r.headline,
    subheadline: r.subheadline,
    bodyHtml: r.bodyHtml,
    highlights: r.highlights,
    faqs: faqsOf(r.faqs),
    ctaText: r.ctaText,
    metaDescription: r.metaDescription,
    status: (['live', 'draft', 'paused'].includes(r.status) ? r.status : 'draft') as LandingStatus,
    isActive: r.status === 'live',
    offerPrice: r.offerPrice,
    regularPrice: r.regularPrice,
    offerText: r.offerText,
    upsellProductId: r.upsellProductId,
    videoUrl: r.videoUrl,
    showCountdown: r.showCountdown,
    showReviews: r.showReviews,
    showWhatsapp: r.showWhatsapp,
    showBundles: r.showBundles,
    packNotes: cleanPackNotes(r.packNotes),
    customHtml: r.customHtml,
    visits: r.visits,
    heroImage: r.heroImage,
    product: r.product
      ? {
          id: r.product.id,
          name: r.product.name,
          slug: r.product.slug,
          image: r.product.images[0]?.path ?? null,
          isActive: r.product.isActive,
        }
      : null,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

function notFound(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
    throw new NotFoundException('Landing page not found');
  }
  throw error;
}

function duplicateSlug(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    throw new ConflictException(['Another landing page already uses this address.']);
  }
  throw error;
}
