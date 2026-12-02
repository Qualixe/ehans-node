import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { DeliveryOfferDto, DeliveryOfferInput } from '@ehans/shared';
import type { DeliveryOffer, Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { LiveDeliveryOffer } from './delivery-offers.js';

const DHAKA_MS = 6 * 3600_000;
/** "2026-12-31" → the end of that Dhaka day. */
const endOfDhakaDay = (day: string) =>
  new Date(new Date(`${day}T23:59:59.999Z`).getTime() - DHAKA_MS);
const dhakaDayOf = (d: Date) => new Date(d.getTime() + DHAKA_MS).toISOString().slice(0, 10);

/** Marketing → Discounts → Delivery offers: admin CRUD and the live list for checkout. */
@Injectable()
export class DeliveryOffersService {
  private readonly logger = new Logger(DeliveryOffersService.name);

  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<DeliveryOfferDto[]> {
    const rows = await this.prisma.deliveryOffer.findMany({ orderBy: { createdAt: 'desc' } });
    const productIds = [...new Set(rows.flatMap((r) => r.productIds))];
    const pageIds = [...new Set(rows.flatMap((r) => r.landingPageIds))];
    const [products, pages] = await Promise.all([
      this.prisma.product.findMany({
        where: { id: { in: productIds } },
        select: {
          id: true,
          name: true,
          images: { orderBy: { position: 'asc' }, take: 1, select: { path: true } },
        },
      }),
      this.prisma.landingPage.findMany({
        where: { id: { in: pageIds } },
        select: { id: true, title: true, slug: true },
      }),
    ]);
    return rows.map((r) => ({
      ...this.toInput(r),
      id: r.id,
      used: r.used,
      live: isLive(r),
      products: products
        .filter((p) => r.productIds.includes(p.id))
        .map((p) => ({ id: p.id, name: p.name, image: p.images[0]?.path ?? null })),
      landingPages: pages.filter((p) => r.landingPageIds.includes(p.id)),
    }));
  }

  async create(input: DeliveryOfferInput): Promise<void> {
    const row = await this.prisma.deliveryOffer.create({ data: this.toData(input) });
    this.logger.log('delivery offer created', { offerId: row.id });
  }

  async update(id: string, input: DeliveryOfferInput): Promise<void> {
    await this.find(id);
    await this.prisma.deliveryOffer.update({ where: { id }, data: this.toData(input) });
  }

  async setActive(id: string, isActive: boolean): Promise<void> {
    await this.find(id);
    await this.prisma.deliveryOffer.update({ where: { id }, data: { isActive } });
  }

  /** Orders keep their charge; they just lose the link to the offer. */
  async remove(id: string): Promise<void> {
    await this.find(id);
    await this.prisma.deliveryOffer.delete({ where: { id } });
    this.logger.log('delivery offer deleted', { offerId: id });
  }

  /** On and not past their end: what checkout picks from. */
  async live(now = new Date()): Promise<LiveDeliveryOffer[]> {
    const rows = await this.prisma.deliveryOffer.findMany({
      where: { isActive: true, OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
    });
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      target: r.target as LiveDeliveryOffer['target'],
      minSubtotal: r.minSubtotal,
      productIds: r.productIds,
      landingPageIds: r.landingPageIds,
      kind: r.kind as LiveDeliveryOffer['kind'],
      insideFee: r.insideFee,
      outsideFee: r.outsideFee,
      zone: r.zone as LiveDeliveryOffer['zone'],
    }));
  }

  /** Counts an order that got the offer (inside the order's transaction). */
  async recordUse(tx: Prisma.TransactionClient, id: string): Promise<void> {
    await tx.deliveryOffer.updateMany({ where: { id }, data: { used: { increment: 1 } } });
  }

  private async find(id: string): Promise<DeliveryOffer> {
    const row = await this.prisma.deliveryOffer.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('That delivery offer no longer exists.');
    return row;
  }

  private toData(i: DeliveryOfferInput) {
    if (i.target === 'products' && !i.productIds.length)
      throw new BadRequestException('Choose at least one product.');
    if (i.target === 'landing' && !i.landingPageIds.length)
      throw new BadRequestException('Choose at least one landing page.');
    if (i.target === 'all' && i.minSubtotal < 1)
      throw new BadRequestException('Enter the order amount.');
    return {
      name: i.name.trim(),
      target: i.target,
      minSubtotal: i.target === 'landing' ? 0 : i.minSubtotal,
      productIds: i.target === 'products' ? [...new Set(i.productIds)] : [],
      landingPageIds: i.target === 'landing' ? [...new Set(i.landingPageIds)] : [],
      kind: i.kind,
      insideFee: i.kind === 'custom' ? i.insideFee : 0,
      outsideFee: i.kind === 'custom' ? i.outsideFee : 0,
      zone: i.kind === 'free' ? i.zone : 'both',
      isActive: i.isActive,
      endsAt: i.endsOn ? endOfDhakaDay(i.endsOn) : null,
    };
  }

  private toInput(r: DeliveryOffer): DeliveryOfferInput {
    return {
      name: r.name,
      target: r.target as DeliveryOfferInput['target'],
      minSubtotal: r.minSubtotal,
      productIds: r.productIds,
      landingPageIds: r.landingPageIds,
      kind: r.kind as DeliveryOfferInput['kind'],
      insideFee: r.insideFee,
      outsideFee: r.outsideFee,
      zone: r.zone as DeliveryOfferInput['zone'],
      isActive: r.isActive,
      endsOn: r.endsAt ? dhakaDayOf(r.endsAt) : null,
    };
  }
}

const isLive = (r: DeliveryOffer, now = new Date()) => r.isActive && (!r.endsAt || r.endsAt > now);
