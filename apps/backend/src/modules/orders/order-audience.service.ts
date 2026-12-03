import { Injectable } from '@nestjs/common';
import {
  BD_MOBILE,
  NOT_SALE_STATUSES,
  type OrderStatusName,
  SMS_AUDIENCES,
  type SmsAudience,
} from '@ehans/shared';
import { PrismaService } from '../../prisma/prisma.service.js';

/** Order sources that come from ads. */
export const AD_SOURCES = ['Facebook', 'Google', 'Instagram', 'TikTok', 'Landing page'];

/** "+88 01711-234567" → "01711234567"; null when it isn't a Bangladeshi mobile number. */
export function mobileOf(phone: string): string | null {
  const local = phone.replace(/[\s-]/g, '').replace(/^\+?88(?=01)/, '');
  return BD_MOBILE.test(local) ? local : null;
}

/**
 * The distinct numbers of each SMS audience. Incomplete checkouts are only numbers that have not
 * ordered; numbers on the block list are in no audience.
 */
export function audiencesFrom(
  orders: { phone: string; status: OrderStatusName }[],
  incomplete: { phone: string }[],
  blocked: string[],
): Record<SmsAudience, string[]> {
  const skip = new Set(blocked.map((p) => mobileOf(p) ?? p));
  const count = new Map<string, number>();
  const delivered = new Set<string>();
  for (const o of orders) {
    const p = mobileOf(o.phone);
    if (!p || skip.has(p)) continue;
    count.set(p, (count.get(p) ?? 0) + 1);
    if (o.status === 'delivered' || o.status === 'partial') delivered.add(p);
  }
  const waiting = new Set<string>();
  for (const i of incomplete) {
    const p = mobileOf(i.phone);
    if (p && !skip.has(p) && !count.has(p)) waiting.add(p);
  }
  return {
    all: [...count.keys()],
    delivered: [...delivered],
    incomplete: [...waiting],
    returning: [...count].filter(([, n]) => n > 1).map(([p]) => p),
  };
}

/** Order facts for the marketing module (audiences, orders from ads). */
@Injectable()
export class OrderAudienceService {
  constructor(private readonly prisma: PrismaService) {}

  async audiences(): Promise<Record<SmsAudience, string[]>> {
    const [orders, incomplete, blocked] = await Promise.all([
      this.prisma.order.findMany({ select: { phone: true, status: true } }),
      this.prisma.incompleteCheckout.findMany({
        where: { state: { not: 'recovered' } },
        select: { phone: true },
      }),
      this.prisma.blockedContact.findMany({ where: { kind: 'phone' }, select: { value: true } }),
    ]);
    return audiencesFrom(
      orders.map((o) => ({ phone: o.phone, status: o.status.toLowerCase() as OrderStatusName })),
      incomplete,
      blocked.map((b) => b.value),
    );
  }

  async audienceCounts(): Promise<Record<SmsAudience, number>> {
    const a = await this.audiences();
    return Object.fromEntries(SMS_AUDIENCES.map((k) => [k, a[k].length])) as Record<
      SmsAudience,
      number
    >;
  }

  notContacted(): Promise<number> {
    return this.prisma.incompleteCheckout.count({ where: { state: 'new' } });
  }

  /** Orders placed since `from` from ad sources, and how many each landing page brought. */
  async fromAds(
    from: Date,
  ): Promise<{ orders: number; value: number; byLandingPage: Map<string, number> }> {
    const rows = await this.prisma.order.findMany({
      where: {
        createdAt: { gte: from },
        OR: [{ source: { in: AD_SOURCES } }, { landingPageId: { not: null } }],
      },
      select: { total: true, status: true, landingPageId: true },
    });
    const byLandingPage = new Map<string, number>();
    let value = 0;
    for (const r of rows) {
      if (!NOT_SALE_STATUSES.includes(r.status.toLowerCase() as OrderStatusName)) value += r.total;
      if (r.landingPageId) {
        byLandingPage.set(r.landingPageId, (byLandingPage.get(r.landingPageId) ?? 0) + 1);
      }
    }
    return { orders: rows.length, value, byLandingPage };
  }
}
