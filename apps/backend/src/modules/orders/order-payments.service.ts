import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleDestroy,
  type OnModuleInit,
  UnprocessableEntityException,
} from '@nestjs/common';
import type {
  AdminUser,
  BkashCallbackResult,
  OrderPaymentInfo,
  PaymentSettingsView,
  PaymentStatus,
} from '@ehans/shared';
import { PrismaService } from '../../prisma/prisma.service.js';
import { type BkashClient, BkashError } from '../payments/bkash-client.js';
import { BkashService } from '../payments/bkash.service.js';
import { SmsService } from '../sms/sms.service.js';
import { OrderPanelService } from './order-panel.service.js';

/** Unpaid bKash orders older than this are checked with bKash and cancelled if not paid. */
const ABANDONED_MS = 30 * 60_000;
const SWEEP_EVERY_MS = 5 * 60_000;

/** A bKash reply means the money was taken for exactly the amount asked (plan or full total). */
export function bkashCompleted(result: Record<string, unknown>, amount: number): boolean {
  return result.transactionStatus === 'Completed' && Number(result.amount) === amount;
}

const str = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '');

/**
 * bKash payments for storefront orders (glowy BkashPaymentController). The order is created
 * first (stock reserved, payment "pending"), the shopper pays on bKash's page, and bKash's word
 * decides: executed (or queried) server-to-server before the order is marked paid. A failed,
 * cancelled or abandoned payment cancels the order and puts its stock back.
 */
@Injectable()
export class OrderPaymentsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OrderPaymentsService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly bkash: BkashService,
    private readonly panel: OrderPanelService,
    private readonly sms: SmsService,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      void this.sweep().catch(() => this.logger.warn('bkash sweep failed'));
    }, SWEEP_EVERY_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** Starts the bKash payment for a just-placed order; returns where to send the shopper. */
  async start(
    order: { number: string; total: number; phone: string },
    callbackURL: string,
  ): Promise<string> {
    try {
      const api = await this.bkash.api();
      const p = await api.createPayment({
        amount: order.total,
        invoice: order.number,
        payer: order.phone,
        callbackURL,
      });
      await this.prisma.order.update({
        where: { number: order.number },
        data: { paymentId: p.paymentID },
      });
      return p.bkashURL;
    } catch (e) {
      await this.fail(order.number, 'failed', e instanceof Error ? e.message : null);
      this.logger.warn('bkash payment could not start', { order: order.number });
      throw new UnprocessableEntityException([
        'We could not connect to bKash. Please try again or choose cash on delivery.',
      ]);
    }
  }

  /** The shopper is back from bKash. The query string is never trusted on its own. */
  async callback(paymentID: string, status: string): Promise<BkashCallbackResult> {
    const order = await this.prisma.order.findFirst({
      where: { paymentMethod: 'bkash', paymentId: paymentID },
      select: { id: true, number: true, accessToken: true },
    });
    if (!order) throw new NotFoundException('Payment not found');
    const done = (paid: boolean, message: string | null): BkashCallbackResult => ({
      paid,
      number: paid ? order.number : null,
      token: paid ? order.accessToken : null,
      message,
    });
    // claim it: a double callback can never execute the payment twice
    const claimed = await this.prisma.order.updateMany({
      where: { id: order.id, paymentStatus: 'pending' },
      data: { paymentStatus: 'processing' },
    });
    if (!claimed.count) {
      const now = await this.prisma.order.findUnique({
        where: { id: order.id },
        select: { paymentStatus: true },
      });
      return now?.paymentStatus === 'paid'
        ? done(true, null)
        : done(false, 'This bKash payment was not completed. Please try again.');
    }
    if (status !== 'success') {
      const cancelled = status === 'cancel';
      await this.fail(order.number, cancelled ? 'cancelled' : 'failed', null);
      return done(
        false,
        cancelled
          ? 'You cancelled the bKash payment. Your bag is saved, try again whenever you are ready.'
          : 'The bKash payment failed. Please try again or choose cash on delivery.',
      );
    }
    const api = await this.bkash.api({ requireEnabled: false });
    const result = await this.settle(api, paymentID);
    if (await this.applyResult(order.number, result, 'execute')) return done(true, null);
    await this.fail(order.number, 'failed', str(result.statusMessage) || null);
    return done(
      false,
      'The bKash payment could not be completed. No money was taken, please try again.',
    );
  }

  /** Execute; if that errors (timeout, already executed …) ask bKash for the real state. */
  private async settle(api: BkashClient, paymentID: string): Promise<Record<string, unknown>> {
    try {
      return await api.executePayment(paymentID);
    } catch (e) {
      this.logger.warn('bkash execute failed, querying', {
        reason: e instanceof Error ? e.message : '',
      });
    }
    try {
      return await api.queryPayment(paymentID);
    } catch {
      return {};
    }
  }

  /** Marks the order paid when bKash reports the full amount completed. */
  private async applyResult(
    number: string,
    result: Record<string, unknown>,
    via: string,
  ): Promise<boolean> {
    const order = await this.prisma.order.findUnique({
      where: { number },
      select: {
        id: true,
        total: true,
        onlineAmount: true,
        status: true,
        customerName: true,
        phone: true,
        paymentStatus: true,
      },
    });
    // what was asked from bKash: the plan's part, or (older orders) the whole total
    const asked = order?.onlineAmount ?? order?.total ?? 0;
    if (!order || !bkashCompleted(result, asked)) return false;
    if (order.paymentStatus === 'paid') return true;
    const trx = str(result.trxID).slice(0, 40) || null;
    await this.prisma.$transaction([
      this.prisma.order.update({
        where: { id: order.id },
        data: {
          paymentStatus: 'paid',
          paymentReference: trx,
          paymentAccount: str(result.customerMsisdn).slice(0, 20) || null,
          // the rest (if any) is collected on delivery
          advance: asked,
        },
      }),
      this.prisma.orderEvent.create({
        data: {
          orderId: order.id,
          kind: 'payment',
          actorName: 'System',
          text:
            `Paid ৳${asked} with bKash` +
            (asked < order.total
              ? ` (advance; ৳${order.total - asked} to collect on delivery)`
              : '') +
            ` (TrxID ${trx ?? '—'}, ${via})` +
            (order.status === 'CANCELLED'
              ? '. The order was cancelled before: check it and reopen it.'
              : ''),
        },
      }),
    ]);
    this.logger.log('bkash payment completed', { orderId: order.id });
    // the "order received" SMS waits until the order is really paid
    void this.sms.orderEvent('placed', {
      number,
      name: order.customerName,
      phone: order.phone,
      total: order.total,
    });
    return true;
  }

  private async fail(number: string, status: PaymentStatus, reason: string | null): Promise<void> {
    await this.prisma.order.updateMany({ where: { number }, data: { paymentStatus: status } });
    await this.panel.cancelUnpaid(number, `bKash payment ${status}${reason ? ` (${reason})` : ''}`);
  }

  /** Every few minutes: bKash orders nobody came back for are checked and settled. */
  async sweep(now = new Date()): Promise<number> {
    const stale = await this.prisma.order.findMany({
      where: {
        paymentMethod: 'bkash',
        paymentStatus: { in: ['pending', 'processing'] },
        createdAt: { lt: new Date(now.getTime() - ABANDONED_MS) },
      },
      select: { number: true, paymentId: true },
      take: 50,
    });
    if (!stale.length) return 0;
    let api: BkashClient | null = null;
    try {
      api = await this.bkash.api({ requireEnabled: false });
    } catch {
      api = null;
    }
    for (const o of stale) {
      let result: Record<string, unknown> = {};
      if (api && o.paymentId) {
        try {
          result = await api.queryPayment(o.paymentId);
        } catch {
          continue; // bKash unreachable: try again next time
        }
      }
      if (!(await this.applyResult(o.number, result, 'checked later'))) {
        await this.fail(o.number, 'cancelled', 'not paid within 30 minutes');
      }
    }
    return stale.length;
  }

  // ---------------------------------------------------------------- admin

  async info(number: string): Promise<OrderPaymentInfo> {
    const o = await this.prisma.order.findUnique({
      where: { number },
      select: {
        paymentMethod: true,
        paymentStatus: true,
        paymentId: true,
        paymentReference: true,
        paymentAccount: true,
      },
    });
    if (!o) throw new NotFoundException('Order not found');
    const online = o.paymentMethod === 'bkash' && Boolean(o.paymentId);
    return {
      method: o.paymentMethod,
      status: (o.paymentStatus as PaymentStatus | null) ?? null,
      paymentId: o.paymentId,
      trxId: o.paymentReference,
      account: o.paymentAccount,
      canCheck: online && o.paymentStatus !== 'refunded',
      canRefund: online && o.paymentStatus === 'paid' && Boolean(o.paymentReference),
    };
  }

  /** "Check with bKash": asks bKash and fixes our record when it differs. */
  async check(
    number: string,
    actor: AdminUser,
  ): Promise<{ message: string; info: OrderPaymentInfo }> {
    const o = await this.prisma.order.findUnique({
      where: { number },
      select: { paymentId: true, paymentStatus: true },
    });
    if (!o?.paymentId) throw new BadRequestException(['This order has no bKash payment.']);
    const api = await this.bkash.api({ requireEnabled: false });
    let result: Record<string, unknown>;
    try {
      result = await api.queryPayment(o.paymentId);
    } catch (e) {
      throw new UnprocessableEntityException([
        `bKash: ${e instanceof BkashError ? e.message : 'no answer'}`,
      ]);
    }
    const state = str(result.transactionStatus) || 'unknown';
    if (
      o.paymentStatus !== 'paid' &&
      (await this.applyResult(number, result, `checked by ${actor.name}`))
    ) {
      return {
        message: 'bKash says this payment is completed. The order is now marked paid.',
        info: await this.info(number),
      };
    }
    return { message: `bKash status: ${state}.`, info: await this.info(number) };
  }

  /** Refunds the whole bKash payment (the order itself is left as it is). */
  async refund(
    number: string,
    reason: string,
    actor: AdminUser,
  ): Promise<{ message: string; info: OrderPaymentInfo }> {
    const o = await this.prisma.order.findUnique({
      where: { number },
      select: {
        id: true,
        total: true,
        advance: true,
        paymentId: true,
        paymentReference: true,
        paymentStatus: true,
      },
    });
    if (!o?.paymentId || !o.paymentReference || o.paymentStatus !== 'paid') {
      throw new BadRequestException(['Only a paid bKash order can be refunded.']);
    }
    const api = await this.bkash.api({ requireEnabled: false });
    let result: Record<string, unknown>;
    try {
      result = await api.refund({
        paymentID: o.paymentId,
        trxID: o.paymentReference,
        // what was actually paid on bKash (an advance, or the whole total)
        amount: o.advance,
        sku: number,
        reason: reason || 'Refund',
      });
    } catch (e) {
      throw new UnprocessableEntityException([
        `bKash: ${e instanceof BkashError ? e.message : 'no answer'}`,
      ]);
    }
    const refundTrx = str(result.refundTrxID) || '—';
    await this.prisma.$transaction([
      this.prisma.order.update({
        where: { id: o.id },
        data: { paymentStatus: 'refunded', advance: 0 },
      }),
      this.prisma.orderEvent.create({
        data: {
          orderId: o.id,
          kind: 'payment',
          actorId: actor.id,
          actorName: actor.name,
          text: `Refunded ৳${o.advance} to bKash by ${actor.name} (refund TrxID ${refundTrx})${reason ? `: ${reason}` : ''}`,
        },
      }),
    ]);
    this.logger.log('bkash payment refunded', { orderId: o.id, staffId: actor.id });
    return {
      message: `Refunded ৳${o.advance}. bKash refund TrxID ${refundTrx}.`,
      info: await this.info(number),
    };
  }

  /** Settings → Payments: the last 30 days of bKash orders. */
  async stats(view: PaymentSettingsView['bkash']): Promise<PaymentSettingsView> {
    const since = new Date(Date.now() - 30 * 24 * 3600_000);
    const rows = await this.prisma.order.groupBy({
      by: ['paymentStatus'],
      where: { paymentMethod: 'bkash', createdAt: { gte: since } },
      _count: { _all: true },
      _sum: { total: true },
    });
    const of = (s: string) => rows.find((r) => r.paymentStatus === s);
    return {
      bkash: view,
      stats: {
        paid: of('paid')?._count._all ?? 0,
        paidAmount: of('paid')?._sum.total ?? 0,
        pending: (of('pending')?._count._all ?? 0) + (of('processing')?._count._all ?? 0),
        failed: (of('failed')?._count._all ?? 0) + (of('cancelled')?._count._all ?? 0),
        refunded: of('refunded')?._count._all ?? 0,
      },
    };
  }
}
