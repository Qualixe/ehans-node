import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import type { CourierName, OrderStatusName } from '@ehans/shared';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CourierService } from '../couriers/courier.service.js';
import { OrderPanelService } from './order-panel.service.js';

/** One courier status update, read from the courier's own payload. */
interface CourierUpdate {
  /** the courier's consignment id (how we find the order) */
  consignmentId: string | null;
  /** our order number, sent back as the merchant reference */
  orderNumber: string | null;
  /** courier status slug, e.g. "delivered", "in_transit" */
  status: string | null;
  /** the courier's fee, when it says */
  fee: number | null;
}

const text = (v: unknown): string | null =>
  typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : null;
const amount = (v: unknown): number | null => {
  const n = Number(v);
  return v !== null && v !== undefined && v !== '' && Number.isFinite(n) ? Math.round(n) : null;
};
/** "order.in-transit" / "In_Transit" → "in_transit" */
const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/^order[._]/, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');

/**
 * Courier webhooks (public, each checked with the secret made on the Couriers page): the courier
 * pushes the parcel's status, we save it on the order and move the order on Delivered, Partial
 * delivery or Return, like "Sync" does by hand.
 *  - Steadfast: `Authorization: Bearer <secret>`; { consignment_id, invoice, status, … }
 *  - Pathao: `X-PATHAO-Signature: <secret>`; { event: "order.delivered", consignment_id,
 *    merchant_order_id, delivery_fee }, plus an `event: "webhook_integration"` handshake
 *  - CarryBee: `X-Carrybee-Webhook-Signature: <secret>`; { event, consignment_id, merchant_order_id }
 */
@Injectable()
export class CourierWebhookService {
  private readonly logger = new Logger(CourierWebhookService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly couriers: CourierService,
    private readonly panel: OrderPanelService,
  ) {}

  /** Throws 401 unless the call carries this courier's secret. */
  authorize(courier: CourierName, secret: string | null | undefined): void {
    if (!this.couriers.webhookAccepts(courier, secret)) {
      this.logger.warn('courier webhook refused', { courier });
      throw new UnauthorizedException('Unknown webhook secret');
    }
  }

  /** Reads the courier's payload; null when it isn't a parcel status update (handshake, payout…). */
  static parse(courier: CourierName, body: unknown): CourierUpdate | null {
    if (!body || typeof body !== 'object') return null;
    const b = body as Record<string, unknown>;
    if (courier === 'steadfast') {
      const status = text(b.status) ?? text(b.delivery_status);
      if (!status) return null;
      return {
        consignmentId: text(b.consignment_id),
        orderNumber: text(b.invoice),
        status: slug(status),
        fee: amount(b.delivery_charge),
      };
    }
    const event = text(b.event);
    if (!event || event === 'webhook_integration') return null;
    return {
      consignmentId: text(b.consignment_id),
      orderNumber: text(b.merchant_order_id),
      status: slug(text(b.order_status) ?? event),
      fee: amount(b.delivery_fee),
    };
  }

  /** Saves the status on the order; returns what happened (for the courier's log). */
  async apply(courier: CourierName, update: CourierUpdate): Promise<string> {
    void this.couriers.webhookUsed(courier);
    const where = update.consignmentId
      ? { courierService: courier, consignmentId: update.consignmentId }
      : update.orderNumber
        ? { courierService: courier, number: update.orderNumber }
        : null;
    if (!where || !update.status) return 'ignored';
    const order = await this.prisma.order.findFirst({
      where,
      select: { id: true, number: true, status: true, courierStatus: true, courier: true },
    });
    // not ours (or booked elsewhere): answer OK so the courier doesn't keep retrying
    if (!order) return 'unknown parcel';
    await this.prisma.order.update({
      where: { id: order.id },
      data: {
        courierStatus: update.status,
        courierSyncedAt: new Date(),
        ...(update.fee !== null ? { courierFee: update.fee } : {}),
      },
    });
    const next = CourierService.orderStatusFor(courier, update.status);
    const current = order.status.toLowerCase() as OrderStatusName;
    if (next && next !== current) {
      try {
        await this.panel.setStatusByCourier(order.number, next, order.courier ?? courier);
      } catch (error) {
        // e.g. stock can't be taken back for a reopened order: keep the courier status, log it
        this.logger.warn('courier webhook could not move the order', {
          orderNumber: order.number,
          to: next,
          error: error instanceof Error ? error.message : String(error),
        });
        return 'status saved';
      }
      this.logger.log('order moved by courier webhook', { orderNumber: order.number, to: next });
      return `order ${next}`;
    }
    return 'status saved';
  }
}
