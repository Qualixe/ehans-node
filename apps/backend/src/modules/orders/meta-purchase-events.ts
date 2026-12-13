import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  META_PURCHASE_STATUSES,
  type MetaPurchaseTrigger,
  NOT_SALE_STATUSES,
  ORDER_STATUS_LABELS,
  type OrderStatusName,
} from '@ehans/shared';
import { PrismaService } from '../../prisma/prisma.service.js';
import { MetaCapiService } from '../settings/meta-capi.service.js';

/**
 * Marketing → Tracking "Send Purchase to Meta": decides when an order's Purchase goes to the
 * Conversions API, at most once per order (`orders.meta_purchase_sent_at`).
 * - "placed": when a cash on delivery order is placed, or an online payment is paid.
 * - "confirmed" / "delivered": when the order reaches that status (META_PURCHASE_STATUSES), so
 *   fake, cancelled and unconfirmed orders never reach Meta as sales.
 * Everything runs in the background and never blocks or fails an order.
 */
@Injectable()
export class MetaPurchaseEvents {
  private readonly logger = new Logger(MetaPurchaseEvents.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly capi: MetaCapiService,
  ) {}

  /** The timing in Marketing → Tracking, or null when the Conversions API can't send. */
  ready(): Promise<MetaPurchaseTrigger | null> {
    return this.capi.readyTrigger();
  }

  /**
   * Orders table "Send to Facebook" / "Send again": staff send (or resend) one order's Purchase
   * by hand, whatever the timing. Meta keeps one event per id, so a resend never doubles a sale.
   */
  async sendByHand(
    number: string,
    actor: { id: string; name: string },
  ): Promise<{ sentAt: string }> {
    if (!(await this.capi.readyTrigger())) {
      throw new BadRequestException(
        'Turn on the Conversions API in Marketing → Tracking & pixels first.',
      );
    }
    const order = await this.prisma.order.findUnique({
      where: { number },
      select: {
        id: true,
        status: true,
        total: true,
        phone: true,
        email: true,
        ipAddress: true,
        metaPurchaseSentAt: true,
      },
    });
    if (!order) throw new NotFoundException('Order not found.');
    if (NOT_SALE_STATUSES.includes(order.status.toLowerCase() as OrderStatusName)) {
      throw new BadRequestException('Cancelled, returned and fake orders are not sales.');
    }
    // one Purchase per order: claim it first (two clicks at once still send one)
    const sentAt = new Date();
    const claimed = order.metaPurchaseSentAt
      ? { count: 0 }
      : await this.prisma.order.updateMany({
          where: { id: order.id, metaPurchaseSentAt: null },
          data: { metaPurchaseSentAt: sentAt },
        });
    if (claimed.count === 0) {
      throw new BadRequestException('This order’s Purchase was already sent to Facebook.');
    }
    try {
      await this.capi.sendPurchase({
        number,
        total: order.total,
        phone: order.phone,
        email: order.email || null,
        ip: order.ipAddress ?? null,
        sourceUrl: null,
      });
    } catch (error) {
      // not sent: free the order so it can be tried again
      await this.prisma.order
        .updateMany({ where: { id: order.id }, data: { metaPurchaseSentAt: null } })
        .catch(() => undefined);
      throw new BadRequestException(
        `Facebook did not take it: ${error instanceof Error ? error.message : 'failed'}`,
      );
    }
    await this.prisma.orderEvent.create({
      data: {
        orderId: order.id,
        kind: 'tracking',
        actorId: actor.id,
        actorName: actor.name,
        text: `Purchase sent to Facebook by ${actor.name}`,
      },
    });
    this.logger.log('meta purchase sent by hand', { number, staffId: actor.id });
    return { sentAt: sentAt.toISOString() };
  }

  /** A storefront order was placed (cash on delivery) or its online payment completed. */
  placed(
    number: string,
    request: { ip?: string | null; sourceUrl?: string | null } = {},
  ): Promise<void> {
    return this.run(number, (trigger) => trigger === 'placed', request, 'order placed');
  }

  /** The order panel / a courier webhook saved a new status. */
  statusChanged(number: string, status: OrderStatusName): Promise<void> {
    return this.run(
      number,
      (trigger) => trigger !== 'placed' && META_PURCHASE_STATUSES[trigger].includes(status),
      {},
      `order ${ORDER_STATUS_LABELS[status]}`,
    );
  }

  private async run(
    number: string,
    due: (trigger: Exclude<Awaited<ReturnType<MetaCapiService['readyTrigger']>>, null>) => boolean,
    request: { ip?: string | null; sourceUrl?: string | null },
    /** why it went now, for the order history ("order Confirmed") */
    why: string,
  ): Promise<void> {
    try {
      const trigger = await this.capi.readyTrigger();
      if (!trigger || !due(trigger)) return;
      // claim the order first: two status changes at once still send one Purchase
      const claimed = await this.prisma.order.updateMany({
        where: { number, metaPurchaseSentAt: null },
        data: { metaPurchaseSentAt: new Date() },
      });
      if (claimed.count === 0) return;
      const order = await this.prisma.order.findUnique({
        where: { number },
        select: { id: true, total: true, phone: true, email: true, ipAddress: true },
      });
      if (!order) return;
      try {
        await this.capi.sendPurchase({
          number,
          total: order.total,
          phone: order.phone,
          email: order.email || null,
          ip: request.ip ?? order.ipAddress ?? null,
          sourceUrl: request.sourceUrl ?? null,
        });
      } catch (error) {
        // not sent: free the order so the next status change (or payment) can try again
        await this.prisma.order
          .updateMany({ where: { number }, data: { metaPurchaseSentAt: null } })
          .catch(() => undefined);
        throw error;
      }
      // the orders table shows "Sent … · automatic" from this entry
      await this.prisma.orderEvent.create({
        data: {
          orderId: order.id,
          kind: 'tracking',
          text: `Purchase sent to Facebook automatically (${why})`,
        },
      });
    } catch (error) {
      this.logger.warn('meta capi purchase failed', {
        number,
        error: error instanceof Error ? error.message : 'failed',
      });
    }
  }
}
