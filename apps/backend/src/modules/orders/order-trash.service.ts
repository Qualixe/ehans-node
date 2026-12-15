import { ConflictException, Injectable, Logger } from '@nestjs/common';
import type { AdminUser, TrashedOrderRow } from '@ehans/shared';
import { Prisma } from '../../generated/prisma/client.js';
import type {
  CouponRedemption,
  Order,
  OrderEvent,
  OrderItem,
  OrderNote,
} from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CatalogCheckoutService, type StockLine } from '../catalog/catalog-checkout.service.js';
import { fromDb, releases } from './order-panel.service.js';

/** What a trashed order keeps (JSON: dates become ISO strings). */
interface Snapshot {
  order: Order;
  items: OrderItem[];
  notes: OrderNote[];
  events: OrderEvent[];
  redemption: CouponRedemption | null;
}

type Json<T> = {
  [K in keyof T]: T[K] extends Date ? string : T[K] extends Date | null ? string | null : T[K];
};

const ORDER_DATES = [
  'courierSentAt',
  'courierSyncedAt',
  'codSettledAt',
  'metaPurchaseSentAt',
  'createdAt',
  'updatedAt',
] as const;

const date = (v: string | null | undefined) => (v ? new Date(v) : null);

/**
 * Order trash: "Delete" in the order panel moves orders here instead of removing them for good.
 * The order leaves `orders` (so every list, report and count drops it, as a delete did), its open
 * stock goes back, and the whole order is kept as JSON until it is restored or deleted forever.
 */
@Injectable()
export class OrderTrashService {
  private readonly logger = new Logger(OrderTrashService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogCheckoutService,
  ) {}

  async list(): Promise<TrashedOrderRow[]> {
    const rows = await this.prisma.trashedOrder.findMany({
      orderBy: { trashedAt: 'desc' },
      take: 500,
      omit: { data: true },
    });
    return rows.map((r) => ({
      number: r.number,
      customerName: r.customerName,
      phone: r.phone,
      status: fromDb(r.status as Order['status']),
      total: r.total,
      items: r.items,
      orderedAt: r.orderedAt.toISOString(),
      trashedAt: r.trashedAt.toISOString(),
      trashedBy: r.trashedByName,
    }));
  }

  count(): Promise<number> {
    return this.prisma.trashedOrder.count();
  }

  /** Moves orders to the trash; open ones put their stock back first. */
  async trash(numbers: string[], actor: AdminUser): Promise<number> {
    let moved = 0;
    for (const number of numbers) {
      await this.prisma.$transaction(async (tx) => {
        const order = await tx.order.findUnique({
          where: { number },
          include: { items: true, notes: true, events: true, redemption: true },
        });
        if (!order) return;
        const { items, notes, events, redemption, ...row } = order;
        if (!releases(fromDb(order.status))) await this.catalog.release(tx, stockLines(items));
        const snapshot: Snapshot = { order: row, items, notes, events, redemption };
        await tx.trashedOrder.create({
          data: {
            id: order.id,
            number: order.number,
            customerName: order.customerName,
            phone: order.phone,
            status: order.status,
            total: order.total,
            items: items.reduce((n, i) => n + i.quantity, 0),
            orderedAt: order.createdAt,
            data: JSON.parse(JSON.stringify(snapshot)) as Prisma.InputJsonValue,
            trashedById: actor.id,
            trashedByName: actor.name,
          },
        });
        await tx.order.delete({ where: { id: order.id } });
        moved++;
      });
    }
    this.logger.log('orders moved to trash', { count: moved, staffId: actor.id });
    return moved;
  }

  /** Puts trashed orders back as they were; open ones take their stock again. */
  async restore(numbers: string[], actor: AdminUser): Promise<number> {
    let restored = 0;
    for (const number of numbers) {
      await this.prisma.$transaction(async (tx) => {
        const trashed = await tx.trashedOrder.findUnique({ where: { number } });
        if (!trashed) return;
        const snap = trashed.data as unknown as Json<Snapshot>;
        const o = snap.order as unknown as Json<Order>;
        const clash = await tx.order.findFirst({
          where: {
            OR: [
              { id: o.id },
              { number: o.number },
              ...(o.paymentId ? [{ paymentId: o.paymentId }] : []),
              ...(o.accessToken ? [{ accessToken: o.accessToken }] : []),
            ],
          },
          select: { number: true },
        });
        if (clash)
          throw new ConflictException([
            `Order #${number} can't be restored: its number is in use.`,
          ]);

        // links to things removed since the order was trashed are dropped, as a delete would
        const users = await existing(tx.user, [
          o.userId,
          o.assignedToId,
          o.createdById,
          ...snap.notes.map((n) => n.authorId),
          ...snap.events.map((e) => e.actorId),
        ]);
        const landing = await existing(tx.landingPage, [o.landingPageId]);
        const offers = await existing(tx.deliveryOffer, [o.deliveryOfferId]);
        const drafts = await existing(tx.incompleteCheckout, [o.recoveredFromId]);
        const draftTaken =
          o.recoveredFromId &&
          (await tx.order.findFirst({ where: { recoveredFromId: o.recoveredFromId } }));
        const items = snap.items as unknown as Json<OrderItem>[];
        const products = await existing(
          tx.product,
          items.map((i) => i.productId),
        );
        const variants = await existing(
          tx.productVariant,
          items.map((i) => i.variantId),
        );

        const dates = Object.fromEntries(
          ORDER_DATES.map((k) => [
            k,
            k === 'createdAt' || k === 'updatedAt' ? new Date(o[k]) : date(o[k]),
          ]),
        ) as Pick<Order, (typeof ORDER_DATES)[number]>;
        const keep = (id: string | null, ok: Set<string>) => (id && ok.has(id) ? id : null);
        await tx.order.create({
          data: {
            ...(o as unknown as Order),
            ...dates,
            userId: keep(o.userId, users),
            assignedToId: keep(o.assignedToId, users),
            createdById: keep(o.createdById, users),
            landingPageId: keep(o.landingPageId, landing),
            deliveryOfferId: keep(o.deliveryOfferId, offers),
            recoveredFromId: draftTaken ? null : keep(o.recoveredFromId, drafts),
          },
        });
        await tx.orderItem.createMany({
          data: items.map((i) => ({
            ...(i as unknown as OrderItem),
            productId: keep(i.productId, products),
            variantId: keep(i.variantId, variants),
            createdAt: new Date(i.createdAt),
            updatedAt: new Date(i.updatedAt),
          })),
        });
        await tx.orderNote.createMany({
          data: snap.notes.map((n) => ({
            ...(n as unknown as OrderNote),
            authorId: keep(n.authorId, users),
            createdAt: new Date(n.createdAt),
          })),
        });
        await tx.orderEvent.createMany({
          data: [
            ...snap.events.map((e) => ({
              ...(e as unknown as OrderEvent),
              actorId: keep(e.actorId, users),
              createdAt: new Date(e.createdAt),
            })),
            {
              orderId: o.id,
              kind: 'edited',
              actorId: actor.id,
              actorName: actor.name,
              text: `Restored from the trash by ${actor.name} (moved there by ${trashed.trashedByName ?? 'staff'})`,
            },
          ],
        });
        const r = snap.redemption as Json<CouponRedemption> | null;
        if (r && (await tx.coupon.findUnique({ where: { id: r.couponId }, select: { id: true } })))
          await tx.couponRedemption.create({
            data: {
              ...(r as unknown as CouponRedemption),
              releasedAt: date(r.releasedAt),
              createdAt: new Date(r.createdAt),
            },
          });
        if (!releases(fromDb(o.status as Order['status']))) {
          const lines = stockLines(
            items.map((i) => ({
              ...i,
              productId: keep(i.productId, products),
              variantId: keep(i.variantId, variants),
            })),
          );
          try {
            await this.catalog.reserve(tx, lines);
          } catch (error) {
            if (!(error instanceof ConflictException)) throw error;
            throw new ConflictException([
              `Order #${number} can't be restored: not enough stock. Add stock first.`,
            ]);
          }
        }
        await tx.trashedOrder.delete({ where: { id: trashed.id } });
        restored++;
      });
    }
    this.logger.log('orders restored from trash', { count: restored, staffId: actor.id });
    return restored;
  }

  /** Deletes trashed orders for good. */
  async purge(numbers: string[], actor: AdminUser): Promise<number> {
    const { count } = await this.prisma.trashedOrder.deleteMany({
      where: { number: { in: numbers } },
    });
    this.logger.log('trashed orders deleted', { count, staffId: actor.id });
    return count;
  }
}

/** Ids in `ids` that still exist in the table. */
async function existing(
  table: {
    findMany(args: {
      where: { id: { in: string[] } };
      select: { id: true };
    }): Promise<{ id: string }[]>;
  },
  ids: (string | null | undefined)[],
): Promise<Set<string>> {
  const want = [...new Set(ids.filter((id): id is string => !!id))];
  if (!want.length) return new Set();
  const rows = await table.findMany({ where: { id: { in: want } }, select: { id: true } });
  return new Set(rows.map((r) => r.id));
}

function stockLines(
  items: {
    productId: string | null;
    variantId: string | null;
    productName: string;
    quantity: number;
  }[],
): StockLine[] {
  return items
    .filter((i): i is typeof i & { productId: string } => i.productId !== null)
    .map((i) => ({
      productId: i.productId,
      variantId: i.variantId,
      name: i.productName,
      quantity: i.quantity,
    }));
}
