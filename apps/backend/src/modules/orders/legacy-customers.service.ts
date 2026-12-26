import { Injectable, Logger } from '@nestjs/common';
import type {
  CustomerHistory,
  LegacyCustomerInput,
  LegacyCustomersSummary,
  LegacyImportResult,
} from '@ehans/shared';
import { OrderStatus } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';

/**
 * Customers of the old website (Customers → Import old customers): their mobile numbers and
 * order counts, read with this site's own orders for the order table's New / Returning badge.
 */
@Injectable()
export class LegacyCustomersService {
  private readonly logger = new Logger(LegacyCustomersService.name);

  constructor(private readonly prisma: PrismaService) {}

  async summary(): Promise<LegacyCustomersSummary> {
    const agg = await this.prisma.legacyCustomer.aggregate({
      _count: { _all: true },
      _sum: { ordersCount: true },
      _max: { updatedAt: true },
    });
    return {
      numbers: agg._count._all,
      orders: agg._sum.ordersCount ?? 0,
      updatedAt: agg._max.updatedAt?.toISOString() ?? null,
    };
  }

  /**
   * Saves one batch: a number already imported takes the file's count and date (importing the
   * same file again changes nothing), a new one is added.
   */
  async import(rows: LegacyCustomerInput[]): Promise<LegacyImportResult> {
    const byPhone = new Map(rows.map((r) => [r.phone, r]));
    const list = [...byPhone.values()];
    const phones = list.map((r) => r.phone);
    const counts = list.map((r) => r.orders);
    const seen = list.map((r) => (r.lastSeen ? new Date(r.lastSeen) : null));
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`
        UPDATE legacy_customers AS l
        SET orders_count = v.orders, last_seen_at = v.seen, updated_at = now()
        FROM unnest(${phones}::text[], ${counts}::int[], ${seen}::timestamptz[]) AS v(phone, orders, seen)
        WHERE l.phone = v.phone`;
      await tx.legacyCustomer.createMany({
        data: list.map((r, i) => ({ phone: r.phone, ordersCount: r.orders, lastSeenAt: seen[i] })),
        skipDuplicates: true,
      });
    });
    this.logger.log('old site customers imported', { batch: list.length });
    return { saved: list.length };
  }

  /** "Remove all": the badges go back to this site's orders only. */
  async clear(): Promise<{ removed: number }> {
    const { count } = await this.prisma.legacyCustomer.deleteMany();
    this.logger.log('old site customers removed', { count });
    return { removed: count };
  }

  /** Old-site order counts of these numbers (numbers not imported are left out). */
  async counts(phones: string[]): Promise<Map<string, number>> {
    const unique = [...new Set(phones)];
    if (!unique.length) return new Map();
    const rows = await this.prisma.legacyCustomer.findMany({
      where: { phone: { in: unique } },
      select: { phone: true, ordersCount: true },
    });
    return new Map(rows.map((r) => [r.phone, r.ordersCount]));
  }

  /**
   * For each order: earlier orders of its number on this site (placed before it; cancelled and
   * fake ones not counted) and on the old site.
   */
  async histories(
    orders: { id: string; phone: string; createdAt: Date }[],
  ): Promise<Map<string, CustomerHistory>> {
    const phones = [...new Set(orders.map((o) => o.phone))];
    if (!phones.length) return new Map();
    const [oldSite, here] = await Promise.all([
      this.counts(phones),
      this.prisma.order.findMany({
        where: {
          phone: { in: phones },
          status: { notIn: [OrderStatus.CANCELLED, OrderStatus.FAKE] },
        },
        select: { id: true, phone: true, createdAt: true },
      }),
    ]);
    const byPhone = new Map<string, Date[]>();
    for (const o of here) byPhone.set(o.phone, [...(byPhone.get(o.phone) ?? []), o.createdAt]);
    return new Map(
      orders.map((o) => [
        o.id,
        {
          here: (byPhone.get(o.phone) ?? []).filter((t) => t < o.createdAt).length,
          oldSite: oldSite.get(o.phone) ?? 0,
        },
      ]),
    );
  }
}
