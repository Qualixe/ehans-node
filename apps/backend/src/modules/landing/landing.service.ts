import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { AdminLandingPage, AdminUser, LandingFaq, PublicLandingPage } from '@ehans/shared';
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

/**
 * Landing pages: single-product sales pages for ads (/lp/<slug>). The page shows the product
 * from the catalog (price, bundles, stock); orders from it are tagged by the orders module.
 * Exported so checkout can check that an order's landing page exists and is live.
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
    if (!page?.isActive || !page.productId) throw new NotFoundException('Page not found');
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
      product,
    };
  }

  /** Checkout: the id of a live landing page, else null (the order is then a plain web order). */
  async liveId(id: string | null | undefined): Promise<string | null> {
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return null;
    const page = await this.prisma.landingPage.findUnique({
      where: { id },
      select: { id: true, isActive: true },
    });
    return page?.isActive ? page.id : null;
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
    await this.checkProduct(input.productId);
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
    await this.checkProduct(input.productId);
    const uploaded = image ? (await this.uploads.storeImage(image, 'landing')).path : null;
    const heroImage = uploaded ?? (input.removeHeroImage ? null : current.heroImage);
    const row = await this.prisma.landingPage
      .update({ where: { id }, data: { ...this.data(input), heroImage }, include })
      .catch(async (error: unknown) => {
        await this.uploads.delete(uploaded);
        return duplicateSlug(error);
      });
    if (current.heroImage && current.heroImage !== heroImage) {
      await this.uploads.delete(current.heroImage);
    }
    this.logger.log('landing page updated', { landingPageId: id, staffId: admin.id });
    return toAdmin(row);
  }

  /** Orders keep their history (their landing page link becomes empty). */
  async remove(id: string, admin: AdminUser): Promise<void> {
    const row = await this.prisma.landingPage
      .delete({ where: { id }, select: { heroImage: true } })
      .catch((error: unknown) => {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
          throw new NotFoundException('Landing page not found');
        }
        throw error;
      });
    await this.uploads.delete(row.heroImage);
    this.logger.log('landing page deleted', { landingPageId: id, staffId: admin.id });
  }

  // ---------------------------------------------------------------- helpers

  private async checkProduct(productId: string): Promise<void> {
    const product = (await this.catalog.productChoices()).find((p) => p.id === productId);
    if (!product) throw new BadRequestException(['Choose the product to sell.']);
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
      isActive: input.isActive,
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
    isActive: r.isActive,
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

function duplicateSlug(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    throw new ConflictException(['Another landing page already uses this address.']);
  }
  throw error;
}
