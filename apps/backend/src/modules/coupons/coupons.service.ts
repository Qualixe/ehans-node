import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  type AdminCoupon,
  type AppliedCoupon,
  type CouponInput,
  type CouponKind,
  type CouponStateFilter,
  normalizeCouponCode,
} from '@ehans/shared';
import { type Coupon, CouponKind as DbKind, Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { type CouponFacts, couponState, evaluateCoupon } from './coupon-rules.js';

const toKind = (k: DbKind): CouponKind => k.toLowerCase() as CouponKind;
const toDbKind = (k: CouponKind): DbKind => k.toUpperCase() as DbKind;
const facts = (c: Coupon): CouponFacts => ({ ...c, kind: toKind(c.kind) });

/** A coupon that applies inside an order's transaction (record it once the order exists). */
export interface CouponHold {
  couponId: string;
  applied: AppliedCoupon;
}

/**
 * Discount coupons: the admin screens (Marketing → Coupons) and the checkout side (check a code,
 * apply it inside the order transaction, give the use back when the order is cancelled).
 * Exported for the orders module, which never reads the coupon tables itself.
 */
@Injectable()
export class CouponsService {
  private readonly logger = new Logger(CouponsService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ---------------------------------------------------------------- admin

  async list(state: CouponStateFilter = 'all', q?: string): Promise<AdminCoupon[]> {
    const search = q?.trim();
    const rows = await this.prisma.coupon.findMany({
      where: search
        ? {
            OR: [
              { code: { contains: search, mode: 'insensitive' } },
              { description: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {},
      orderBy: { createdAt: 'desc' },
    });
    const usage = await this.usage(rows.map((r) => r.id));
    const now = new Date();
    const items = rows.map((r) => this.toAdmin(r, usage.get(r.id), now));
    return state === 'all' ? items : items.filter((c) => c.state === state);
  }

  async get(id: string): Promise<AdminCoupon> {
    const row = await this.prisma.coupon.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Coupon not found');
    return this.toAdmin(row, (await this.usage([id])).get(id), new Date());
  }

  async create(input: CouponInput): Promise<AdminCoupon> {
    const row = await this.prisma.coupon.create({ data: this.data(input) }).catch(duplicate);
    this.logger.log('coupon created', { couponId: row.id });
    return this.toAdmin(row, undefined, new Date());
  }

  async update(id: string, input: CouponInput): Promise<AdminCoupon> {
    await this.prisma.coupon
      .update({ where: { id }, data: this.data(input) })
      .catch(notFound)
      .catch(duplicate);
    this.logger.log('coupon updated', { couponId: id });
    return this.get(id);
  }

  async setActive(id: string, isActive: boolean): Promise<void> {
    await this.prisma.coupon.update({ where: { id }, data: { isActive } }).catch(notFound);
    this.logger.log(isActive ? 'coupon enabled' : 'coupon disabled', { couponId: id });
  }

  /** Only coupons no order ever used can be deleted (the rest keep their history: switch them off). */
  async remove(id: string): Promise<void> {
    const used = await this.prisma.couponRedemption.count({ where: { couponId: id } });
    if (used > 0) {
      throw new ConflictException([
        'This coupon was used on orders, so it can’t be deleted. Switch it off instead.',
      ]);
    }
    await this.prisma.coupon.delete({ where: { id } }).catch(notFound);
    this.logger.log('coupon deleted', { couponId: id });
  }

  // ---------------------------------------------------------------- checkout

  /**
   * Checkout quote: does the code apply to products worth `merchandise` taka? Read only (the
   * order itself re-checks under a lock). `phone` enables the per-customer limit.
   */
  async check(
    code: string,
    merchandise: number,
    phone: string | null,
  ): Promise<{ applied: AppliedCoupon } | { error: string }> {
    const coupon = await this.prisma.coupon.findUnique({
      where: { code: normalizeCouponCode(code) },
    });
    if (!coupon) return { error: "This code isn't valid." };
    return evaluateCoupon(
      facts(coupon),
      merchandise,
      await this.counts(this.prisma, coupon.id, phone),
    );
  }

  /**
   * Placing an order: locks the coupon row (so two orders can't take its last use), checks it
   * and returns what it gives. Throws the shopper-facing reason when it doesn't apply.
   */
  async apply(
    tx: Prisma.TransactionClient,
    code: string,
    merchandise: number,
    phone: string,
  ): Promise<CouponHold> {
    const normalized = normalizeCouponCode(code);
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM coupons WHERE code = ${normalized} FOR UPDATE`;
    const id = locked[0]?.id;
    const coupon = id ? await tx.coupon.findUnique({ where: { id } }) : null;
    if (!coupon) throw new BadRequestException(["This coupon code isn't valid."]);
    const result = evaluateCoupon(
      facts(coupon),
      merchandise,
      await this.counts(tx, coupon.id, phone),
    );
    if ('error' in result) throw new BadRequestException([result.error]);
    return { couponId: coupon.id, applied: result.applied };
  }

  /** Saves the order's use of the coupon (same transaction as the order). */
  async record(
    tx: Prisma.TransactionClient,
    hold: CouponHold,
    orderId: string,
    phone: string,
  ): Promise<void> {
    await tx.couponRedemption.create({
      data: { couponId: hold.couponId, orderId, phone, discount: hold.applied.discount },
    });
  }

  /**
   * Cancelled, returned and fake orders give their coupon use back; reopening one takes it
   * again (staff decide, so the limits aren't re-checked). No-op for orders without a coupon.
   */
  async setReleased(
    tx: Prisma.TransactionClient,
    orderId: string,
    released: boolean,
  ): Promise<void> {
    await tx.couponRedemption.updateMany({
      where: { orderId, releasedAt: released ? null : { not: null } },
      data: { releasedAt: released ? new Date() : null },
    });
  }

  // ---------------------------------------------------------------- helpers

  private async counts(
    db: Prisma.TransactionClient | PrismaService,
    couponId: string,
    phone: string | null,
  ) {
    const [used, usedByPhone] = await Promise.all([
      db.couponRedemption.count({ where: { couponId, releasedAt: null } }),
      phone
        ? db.couponRedemption.count({ where: { couponId, phone, releasedAt: null } })
        : Promise.resolve(null),
    ]);
    return { used, usedByPhone };
  }

  /** Open uses and taka given per coupon. */
  private async usage(ids: string[]): Promise<Map<string, { used: number; given: number }>> {
    if (!ids.length) return new Map();
    const rows = await this.prisma.couponRedemption.groupBy({
      by: ['couponId'],
      where: { couponId: { in: ids }, releasedAt: null },
      _count: { _all: true },
      _sum: { discount: true },
    });
    return new Map(
      rows.map((r) => [r.couponId, { used: r._count._all, given: r._sum.discount ?? 0 }]),
    );
  }

  private toAdmin(
    row: Coupon,
    usage: { used: number; given: number } | undefined,
    now: Date,
  ): AdminCoupon {
    const used = usage?.used ?? 0;
    return {
      id: row.id,
      code: row.code,
      description: row.description,
      kind: toKind(row.kind),
      value: row.value,
      minSubtotal: row.minSubtotal,
      maxDiscount: row.maxDiscount,
      usageLimit: row.usageLimit,
      perCustomerLimit: row.perCustomerLimit,
      startsAt: row.startsAt?.toISOString() ?? null,
      endsAt: row.endsAt?.toISOString() ?? null,
      isActive: row.isActive,
      used,
      discountGiven: usage?.given ?? 0,
      state: couponState(facts(row), used, now),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  /** Checks the rules the DTO can't (they depend on the kind) and maps to columns. */
  private data(input: CouponInput) {
    const errors: string[] = [];
    if (input.kind === 'percent' && (input.value < 1 || input.value > 100)) {
      errors.push('A percentage discount must be between 1 and 100.');
    }
    if (input.kind === 'fixed' && input.value < 1) {
      errors.push('Enter the taka amount to take off.');
    }
    const startsAt = input.startsAt ? new Date(input.startsAt) : null;
    const endsAt = input.endsAt ? new Date(input.endsAt) : null;
    if (startsAt && endsAt && endsAt <= startsAt) {
      errors.push('The end date must be after the start date.');
    }
    if (errors.length) throw new BadRequestException(errors);
    return {
      code: normalizeCouponCode(input.code),
      description: input.description?.trim() || null,
      kind: toDbKind(input.kind),
      value: input.kind === 'free_shipping' ? 0 : input.value,
      minSubtotal: input.minSubtotal,
      maxDiscount: input.kind === 'percent' ? (input.maxDiscount ?? null) : null,
      usageLimit: input.usageLimit ?? null,
      perCustomerLimit: input.perCustomerLimit ?? null,
      startsAt,
      endsAt,
      isActive: input.isActive,
    };
  }
}

function notFound(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
    throw new NotFoundException('Coupon not found');
  }
  throw error;
}

function duplicate(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    throw new ConflictException(['A coupon with this code already exists.']);
  }
  throw error;
}
