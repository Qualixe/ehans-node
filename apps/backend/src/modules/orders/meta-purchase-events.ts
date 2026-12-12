import { Injectable, Logger } from '@nestjs/common';
import { META_PURCHASE_STATUSES, type OrderStatusName } from '@ehans/shared';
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

  /** A storefront order was placed (cash on delivery) or its online payment completed. */
  placed(
    number: string,
    request: { ip?: string | null; sourceUrl?: string | null } = {},
  ): Promise<void> {
    return this.run(number, (trigger) => trigger === 'placed', request);
  }

  /** The order panel / a courier webhook saved a new status. */
  statusChanged(number: string, status: OrderStatusName): Promise<void> {
    return this.run(
      number,
      (trigger) => trigger !== 'placed' && META_PURCHASE_STATUSES[trigger].includes(status),
      {},
    );
  }

  private async run(
    number: string,
    due: (trigger: Exclude<Awaited<ReturnType<MetaCapiService['readyTrigger']>>, null>) => boolean,
    request: { ip?: string | null; sourceUrl?: string | null },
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
        select: { total: true, phone: true, email: true, ipAddress: true },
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
    } catch (error) {
      this.logger.warn('meta capi purchase failed', {
        number,
        error: error instanceof Error ? error.message : 'failed',
      });
    }
  }
}
