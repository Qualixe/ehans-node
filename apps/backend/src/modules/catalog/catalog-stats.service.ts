import { Injectable } from '@nestjs/common';
import { type AdminNotification, type DashboardMetrics, LOW_STOCK_THRESHOLD } from '@ehans/shared';
import { PrismaService } from '../../prisma/prisma.service.js';

/** Catalog figures for the admin dashboard and navigation badges. */
@Injectable()
export class CatalogStatsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Active products at or below the low-stock threshold, lowest first. */
  /** Active products at or below their own low-stock level (else the shop default). */
  private lowWhere() {
    return {
      isActive: true,
      OR: [
        { lowStockAlert: null, stock: { lte: LOW_STOCK_THRESHOLD } },
        { stock: { lte: this.prisma.product.fields.lowStockAlert } },
      ],
    };
  }

  async lowStock(limit = 6): Promise<DashboardMetrics['lowStock']> {
    const products = await this.prisma.product.findMany({
      where: this.lowWhere(),
      orderBy: [{ stock: 'asc' }, { name: 'asc' }],
      take: limit,
      select: {
        id: true,
        slug: true,
        name: true,
        stock: true,
        images: { orderBy: { position: 'asc' }, take: 1, select: { path: true } },
      },
    });
    return products.map((p) => ({
      id: p.id,
      slug: p.slug,
      name: p.name,
      stock: p.stock,
      image: p.images[0]?.path ?? null,
    }));
  }

  lowStockCount(): Promise<number> {
    return this.prisma.product.count({
      where: this.lowWhere(),
    });
  }

  /** Bell feed: reviews waiting for approval, newest first. */
  async pendingReviewNotifications(limit = 10): Promise<AdminNotification[]> {
    const rows = await this.prisma.review.findMany({
      where: { isApproved: false },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: {
        id: true,
        name: true,
        rating: true,
        body: true,
        createdAt: true,
        product: { select: { name: true } },
      },
    });
    return rows.map((r) => ({
      id: `review:${r.id}`,
      kind: 'review',
      title: `${r.rating}★ review from ${r.name}`,
      text: `${r.product.name}: ${r.body}`.slice(0, 120),
      href: '/admin/reviews',
      at: r.createdAt.toISOString(),
    }));
  }

  pendingReviewCount(): Promise<number> {
    return this.prisma.review.count({ where: { isApproved: false } });
  }
}
