import { HttpException, HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { ProductReviewsPage, ReviewInput, ReviewSort } from '@ehans/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { PushService } from '../push/push.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { LoginThrottle } from '../auth/login-throttle.js';

const PAGE_SIZE = 5;

const ORDER: Record<ReviewSort, Prisma.ReviewOrderByWithRelationInput[]> = {
  recent: [{ createdAt: 'desc' }],
  highest: [{ rating: 'desc' }, { createdAt: 'desc' }],
  lowest: [{ rating: 'asc' }, { createdAt: 'desc' }],
};

/**
 * Product page reviews (Shopify-style): approved reviews with a star breakdown, and the
 * "Write a review" popup, saved as pending for staff to approve in Products → Reviews.
 */
@Injectable()
export class ReviewsService {
  private readonly logger = new Logger(ReviewsService.name);
  /** 3 reviews per 10 minutes per network. */
  private readonly throttle = new LoginThrottle(3, 10 * 60_000);

  constructor(
    private readonly prisma: PrismaService,
    private readonly push: PushService,
  ) {}

  async list(slug: string, sort: ReviewSort, page: number): Promise<ProductReviewsPage> {
    const productId = await this.productId(slug);
    const where = { productId, isApproved: true };
    const [groups, rows] = await Promise.all([
      this.prisma.review.groupBy({ by: ['rating'], where, _count: { _all: true } }),
      this.prisma.review.findMany({
        where,
        orderBy: ORDER[sort],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: { id: true, name: true, rating: true, title: true, body: true, createdAt: true },
      }),
    ]);
    const breakdown = [5, 4, 3, 2, 1].map(
      (star) => groups.find((g) => g.rating === star)?._count._all ?? 0,
    );
    const count = breakdown.reduce((n, c) => n + c, 0);
    const sum = groups.reduce((n, g) => n + g.rating * g._count._all, 0);
    return {
      summary: { average: count ? Math.round((sum / count) * 10) / 10 : 0, count, breakdown },
      items: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
      page,
      totalPages: Math.max(1, Math.ceil(count / PAGE_SIZE)),
    };
  }

  async submit(slug: string, input: ReviewInput, ip: string | undefined): Promise<void> {
    const key = ip ?? 'unknown';
    const wait = this.throttle.retryAfter(key);
    if (wait > 0) {
      throw new HttpException(
        `Too many reviews from your network. Please try again in ${Math.ceil(wait / 60)} minutes.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const productId = await this.productId(slug);
    this.throttle.hit(key);
    const row = await this.prisma.review.create({
      data: {
        productId,
        rating: input.rating,
        title: input.title ?? null,
        body: input.body,
        name: input.name,
        email: input.email ?? null,
        ipAddress: ip?.slice(0, 45) ?? null,
      },
      select: { id: true },
    });
    this.logger.log('review received', { reviewId: row.id, productId });
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      select: {
        name: true,
        images: { orderBy: { position: 'asc' }, take: 1, select: { path: true } },
      },
    });
    this.push.review({
      name: input.name,
      rating: input.rating,
      title: input.title ?? null,
      body: input.body,
      product: product?.name ?? null,
      image: product?.images[0]?.path ?? null,
    });
  }

  private async productId(slug: string): Promise<string> {
    const product = await this.prisma.product.findFirst({
      where: { slug, isActive: true },
      select: { id: true },
    });
    if (!product) throw new NotFoundException('Product not found');
    return product.id;
  }
}
