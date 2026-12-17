import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  type AdminUser,
  COURIER_IDS,
  type CourierName,
  NOT_SALE_STATUSES,
  type OrderStatusName,
} from '@ehans/shared';
import { OrderStatus } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CourierService } from '../couriers/courier.service.js';
import { COURIER_NAMES, OrderPanelService } from './order-panel.service.js';

export interface CourierBookingInput {
  courier: string;
  /** Cash to collect; defaults to the order's total minus advance */
  cod?: number;
  note?: string | null;
  /** Pathao / CarryBee parcel weight (kg); default = the courier's default weight */
  weightKg?: number;
  pathao?: { cityId: number; zoneId: number; areaId?: number | null; weightKg?: number };
}

/**
 * "Send to courier" (glowy OrderCourierController): books the parcel with the courier's API,
 * stores the real consignment and marks the order Shipped. Sync pulls the courier's status.
 */
@Injectable()
export class OrderCourierService {
  private readonly logger = new Logger(OrderCourierService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly couriers: CourierService,
    private readonly panel: OrderPanelService,
  ) {}

  async book(number: string, input: CourierBookingInput, actor: AdminUser) {
    const order = await this.prisma.order.findUnique({
      where: { number },
      include: { items: { select: { productName: true, variantTitle: true, quantity: true } } },
    });
    if (!order) throw new NotFoundException('Order not found');
    const status = order.status.toLowerCase() as OrderStatusName;
    if (order.consignmentId) {
      throw new BadRequestException([`#${number} is already booked (CN ${order.consignmentId}).`]);
    }
    if (NOT_SALE_STATUSES.includes(status)) {
      throw new BadRequestException([`#${number} is ${status}; it can't be sent to a courier.`]);
    }
    if (await this.panel.isBlocked(order.phone, order.ipAddress)) {
      throw new BadRequestException([`#${number}: the customer is blocked.`]);
    }

    const cod = Math.max(0, Math.round(input.cod ?? order.total - order.advance));
    const defaults = (COURIER_IDS as readonly string[]).includes(input.courier)
      ? this.couriers.defaultsFor(input.courier as CourierName)
      : null;
    const booking = await this.couriers.book(input.courier, {
      invoice: order.number,
      name: order.customerName,
      phone: order.phone,
      altPhone: order.altPhone,
      email: order.email ?? order.billingEmail,
      address: `${order.address}, ${order.city}`,
      cod,
      itemDescription: order.items
        .map(
          (i) => `${i.productName}${i.variantTitle ? ` (${i.variantTitle})` : ''} x${i.quantity}`,
        )
        .join(', '),
      quantity: order.items.reduce((n, i) => n + i.quantity, 0),
      // the rider note: typed now, else the order's note, else the courier's default note
      note: input.note ?? order.note ?? (defaults?.note || null),
      weightKg: input.weightKg ?? input.pathao?.weightKg ?? defaults?.weightKg,
      pathao: input.pathao,
    });
    const name = COURIER_NAMES[input.courier] ?? input.courier;

    await this.prisma.$transaction([
      this.prisma.order.update({
        where: { id: order.id },
        data: {
          courier: name,
          courierService: input.courier,
          consignmentId: booking.consignmentId,
          trackingNumber: booking.trackingCode,
          courierStatus: booking.status,
          courierFee: booking.fee,
          codAmount: cod,
          courierSentAt: new Date(),
          // a new CN needs a new slip: the order waits in "Not printed"
          slipPrintedAt: null,
          status: OrderStatus.SHIPPED,
        },
      }),
      this.prisma.orderEvent.create({
        data: {
          orderId: order.id,
          kind: 'courier',
          actorId: actor.id,
          actorName: actor.name,
          text: `Sent to ${name} (CN ${booking.consignmentId}) by ${actor.name}`,
        },
      }),
    ]);
    // "on the way" SMS with the tracking code (same as setting the status to Shipped)
    if (status !== 'shipped') this.panel.notify(number, 'shipped');
    this.logger.log('parcel booked', {
      orderId: order.id,
      courier: input.courier,
      staffId: actor.id,
    });
    return { number, consignmentId: booking.consignmentId, trackingCode: booking.trackingCode };
  }

  /** Bulk "Send to courier": books each order; failures are reported, not fatal. */
  async bookMany(numbers: string[], courier: string, actor: AdminUser) {
    const booked: string[] = [];
    const failed: { number: string; reason: string }[] = [];
    for (const number of numbers) {
      try {
        await this.book(number, { courier }, actor);
        booked.push(number);
      } catch (error) {
        const reason =
          error instanceof Error && 'getResponse' in error
            ? String(
                ((error as { getResponse: () => { message?: unknown } }).getResponse().message as
                  string[] | string | undefined) ?? error.message,
              )
            : 'failed';
        failed.push({ number, reason });
      }
    }
    return { booked, failed };
  }

  /**
   * Couriers → "Send confirmed orders automatically": books just-confirmed orders with the
   * default courier (Steadfast) in the background. Failures are logged and the order stays
   * confirmed, to be sent by hand.
   */
  autoSend(numbers: string[], actor: AdminUser): void {
    const courier = this.couriers.autoSendCourier();
    if (!courier || !numbers.length) return;
    void this.bookMany(numbers, courier, actor).then((r) => {
      if (r.booked.length)
        this.logger.log('auto-sent to courier', { count: r.booked.length, courier });
      for (const f of r.failed)
        this.logger.warn('auto-send failed', { number: f.number, reason: f.reason });
    });
  }

  /**
   * Takes the courier booking off the order (after the parcel was deleted / cancelled in the
   * courier's own panel): CN, tracking and courier cleared, a Shipped order goes back to Ready for
   * delivery, so it can be sent again. Nothing is sent to the courier.
   */
  async unbook(number: string, actor: AdminUser) {
    const order = await this.prisma.order.findUnique({
      where: { number },
      select: { id: true, status: true, courier: true, consignmentId: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (!order.consignmentId && !order.courier) {
      throw new BadRequestException(['This order has no courier booking.']);
    }
    const status = order.status.toLowerCase() as OrderStatusName;
    if (status === 'delivered' || status === 'partial' || status === 'returned') {
      throw new BadRequestException([
        `#${number} is ${status}; its courier booking can't be removed.`,
      ]);
    }
    const what = order.consignmentId
      ? `${order.courier ?? 'courier'} booking (CN ${order.consignmentId})`
      : `${order.courier} booking`;
    await this.prisma.$transaction([
      this.prisma.order.update({
        where: { id: order.id },
        data: {
          courier: null,
          courierService: null,
          consignmentId: null,
          trackingNumber: null,
          courierStatus: null,
          courierFee: null,
          codAmount: null,
          courierSentAt: null,
          courierSyncedAt: null,
          slipPrintedAt: null,
          ...(status === 'shipped' ? { status: OrderStatus.READY } : {}),
        },
      }),
      this.prisma.orderEvent.create({
        data: {
          orderId: order.id,
          kind: 'courier',
          actorId: actor.id,
          actorName: actor.name,
          text: `Removed the ${what} by ${actor.name}`,
        },
      }),
    ]);
    this.logger.log('courier booking removed', { orderId: order.id, staffId: actor.id });
    return { number, status: status === 'shipped' ? 'ready' : status };
  }

  /** Pulls the courier's status; delivered / partial / returned move the order too. */
  async sync(number: string, actor: AdminUser) {
    const order = await this.prisma.order.findUnique({
      where: { number },
      select: { id: true, courierService: true, consignmentId: true, status: true },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (!order.courierService || !order.consignmentId) {
      throw new BadRequestException(['This order has not been sent to a courier yet.']);
    }
    const courierStatus = await this.couriers.status(order.courierService, order.consignmentId);
    await this.prisma.order.update({
      where: { id: order.id },
      data: { courierStatus, courierSyncedAt: new Date() },
    });
    const next = CourierService.orderStatusFor(order.courierService, courierStatus);
    if (next && next !== (order.status.toLowerCase() as OrderStatusName)) {
      await this.panel.setStatus(number, next, actor);
    }
    return { courierStatus, status: next ?? (order.status.toLowerCase() as OrderStatusName) };
  }
}
