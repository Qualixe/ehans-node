import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleDestroy,
  type OnModuleInit,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  isManualMethod,
  MANUAL_WALLETS,
  ONLINE_METHOD_LABELS,
  ONLINE_METHODS,
  type OnlineMethod,
} from '@ehans/shared';
import type {
  AdminUser,
  BkashCallbackResult,
  OrderPaymentInfo,
  PaymentSettingsView,
  PaymentStatus,
} from '@ehans/shared';
import { PushService } from '../push/push.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { MetaPurchaseEvents } from './meta-purchase-events.js';
import { type BkashClient, BkashError } from '../payments/bkash-client.js';
import { BkashService } from '../payments/bkash.service.js';
import { GatewaysService } from '../payments/gateways.service.js';
import { nagadCompleted } from '../payments/nagad-client.js';
import { sslcommerzCompleted } from '../payments/sslcommerz-client.js';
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
    private readonly gateways: GatewaysService,
    private readonly metaEvents: MetaPurchaseEvents,
    private readonly push: PushService,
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

  /** Starts the online payment for a just-placed order; returns where to send the shopper. */
  async start(
    order: {
      number: string;
      total: number;
      phone: string;
      method?: OnlineMethod;
      ip?: string | null;
      name?: string;
      email?: string | null;
      address?: string;
      city?: string;
      product?: string;
    },
    callbackURL: string,
  ): Promise<string> {
    const method = order.method ?? 'bkash';
    const label = ONLINE_METHOD_LABELS[method];
    try {
      let paymentId: string;
      let url: string;
      if (method === 'nagad') {
        const api = await this.gateways.nagadApi();
        const p = await api.createPayment({
          orderId: order.number,
          amount: order.total,
          callbackURL,
          ip: order.ip || '127.0.0.1',
        });
        [paymentId, url] = [p.paymentRefId, p.url];
      } else if (method === 'sslcommerz') {
        const api = await this.gateways.sslApi();
        const p = await api.createSession({
          tranId: order.number,
          amount: order.total,
          returnUrl: callbackURL,
          customer: {
            name: order.name ?? '',
            phone: order.phone,
            email: order.email ?? null,
            address: order.address ?? '',
            city: order.city ?? '',
          },
          product: order.product ?? `Order ${order.number}`,
        });
        [paymentId, url] = [p.sessionKey, p.url];
      } else {
        const api = await this.bkash.api();
        const p = await api.createPayment({
          amount: order.total,
          invoice: order.number,
          payer: order.phone,
          callbackURL,
        });
        [paymentId, url] = [p.paymentID, p.bkashURL];
      }
      await this.prisma.order.update({
        where: { number: order.number },
        data: { paymentId: paymentId.slice(0, 80) },
      });
      return url;
    } catch (e) {
      await this.fail(order.number, 'failed', e instanceof Error ? e.message : null, label);
      this.logger.warn('online payment could not start', { order: order.number, method });
      throw new UnprocessableEntityException([
        `We could not connect to ${label}. Please try again or choose cash on delivery.`,
      ]);
    }
  }

  /** Claims a pending payment (a double return can never settle it twice). */
  private async claim(orderId: string): Promise<'claimed' | 'paid' | 'gone'> {
    const claimed = await this.prisma.order.updateMany({
      where: { id: orderId, paymentStatus: 'pending' },
      data: { paymentStatus: 'processing' },
    });
    if (claimed.count) return 'claimed';
    const now = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: { paymentStatus: true },
    });
    return now?.paymentStatus === 'paid' ? 'paid' : 'gone';
  }

  private static result(
    order: { number: string; accessToken: string | null },
    paid: boolean,
    message: string | null,
  ): BkashCallbackResult {
    return {
      paid,
      number: paid ? order.number : null,
      token: paid ? order.accessToken : null,
      message,
    };
  }

  /** The shopper is back from Nagad (?payment_ref_id=…&status=Success|Aborted|Failed). */
  async nagadCallback(paymentRefId: string, status: string): Promise<BkashCallbackResult> {
    const order = await this.prisma.order.findFirst({
      where: { paymentMethod: 'nagad', paymentId: paymentRefId },
      select: { id: true, number: true, accessToken: true },
    });
    if (!order) throw new NotFoundException('Payment not found');
    const done = (paid: boolean, m: string | null) => OrderPaymentsService.result(order, paid, m);
    const state = await this.claim(order.id);
    if (state !== 'claimed') {
      return state === 'paid'
        ? done(true, null)
        : done(false, 'This Nagad payment was not completed. Please try again.');
    }
    if (status !== 'Success') {
      const cancelled = status === 'Aborted' || status === 'Cancelled';
      await this.fail(order.number, cancelled ? 'cancelled' : 'failed', null, 'Nagad');
      return done(
        false,
        cancelled
          ? 'You cancelled the Nagad payment. Your bag is saved, try again whenever you are ready.'
          : 'The Nagad payment failed. Please try again or choose cash on delivery.',
      );
    }
    let result: Record<string, unknown> = {};
    try {
      result = await (await this.gateways.nagadApi({ requireEnabled: false })).verify(paymentRefId);
    } catch {
      // Nagad unreachable: leave it for the sweep, which asks again
      await this.prisma.order.updateMany({
        where: { id: order.id, paymentStatus: 'processing' },
        data: { paymentStatus: 'pending' },
      });
      return done(
        false,
        'We could not confirm the Nagad payment yet. If money was taken, we will confirm your order shortly.',
      );
    }
    if (await this.applyNagad(order.number, result, 'verified')) return done(true, null);
    await this.fail(order.number, 'failed', str(result.status) || null, 'Nagad');
    return done(false, 'The Nagad payment could not be completed. Please try again.');
  }

  /** The shopper is back from SSLCommerz (it posts tran_id, val_id and status). */
  async sslcommerzCallback(
    tranId: string,
    valId: string | null | undefined,
    status: string,
  ): Promise<BkashCallbackResult> {
    const order = await this.prisma.order.findFirst({
      where: { paymentMethod: 'sslcommerz', number: tranId },
      select: { id: true, number: true, accessToken: true },
    });
    if (!order) throw new NotFoundException('Payment not found');
    const label = ONLINE_METHOD_LABELS.sslcommerz;
    const done = (paid: boolean, m: string | null) => OrderPaymentsService.result(order, paid, m);
    const state = await this.claim(order.id);
    if (state !== 'claimed') {
      return state === 'paid'
        ? done(true, null)
        : done(false, 'This payment was not completed. Please try again.');
    }
    const api = await this.gateways.sslApi({ requireEnabled: false });
    let result: Record<string, unknown> = {};
    try {
      // the posted status is never trusted: ask SSLCommerz (by val_id, else by our order number)
      result = valId ? await api.validate(valId) : await api.findByTranId(order.number);
    } catch {
      result = {};
    }
    if (await this.applySsl(order.number, result, 'validated')) return done(true, null);
    const cancelled = status === 'cancel' || status === 'cancelled';
    await this.fail(order.number, cancelled ? 'cancelled' : 'failed', null, label);
    return done(
      false,
      cancelled
        ? 'You cancelled the payment. Your bag is saved, try again whenever you are ready.'
        : 'The payment was not completed. Please try again or choose cash on delivery.',
    );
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

  /** bKash reported the amount asked as completed. */
  private applyResult(number: string, result: Record<string, unknown>, via: string) {
    return this.markPaid(
      number,
      (asked) => ({
        ok: bkashCompleted(result, asked),
        trx: str(result.trxID),
        account: str(result.customerMsisdn),
      }),
      via,
      'bKash',
    );
  }

  private applyNagad(number: string, result: Record<string, unknown>, via: string) {
    return this.markPaid(
      number,
      (asked) => ({
        ok: nagadCompleted(result, asked),
        trx: str(result.issuerPaymentRefNo) || str(result.paymentRefId),
        account: str(result.clientMobileNo),
      }),
      via,
      'Nagad',
    );
  }

  private applySsl(number: string, result: Record<string, unknown>, via: string) {
    return this.markPaid(
      number,
      (asked) => ({
        ok: sslcommerzCompleted(result, asked, number),
        trx: str(result.bank_tran_id) || str(result.val_id),
        account: str(result.card_issuer) || str(result.card_type),
      }),
      via,
      ONLINE_METHOD_LABELS.sslcommerz,
    );
  }

  /**
   * Marks the order paid when the gateway took exactly the amount asked (the plan's part, or
   * the whole total for older orders); the rest is collected on delivery.
   */
  private async markPaid(
    number: string,
    check: (asked: number) => { ok: boolean; trx: string; account: string },
    via: string,
    label: string,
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
    const asked = order?.onlineAmount ?? order?.total ?? 0;
    const outcome = check(asked);
    if (!order || !outcome.ok) return false;
    if (order.paymentStatus === 'paid') return true;
    const trx = outcome.trx.slice(0, 40) || null;
    await this.prisma.$transaction([
      this.prisma.order.update({
        where: { id: order.id },
        data: {
          paymentStatus: 'paid',
          paymentReference: trx,
          paymentAccount: outcome.account.slice(0, 20) || null,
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
            `Paid ৳${asked} with ${label}` +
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
    this.logger.log('online payment completed', { orderId: order.id, label });
    // the "order received" SMS waits until the order is really paid
    void this.sms.orderEvent('placed', {
      number,
      name: order.customerName,
      phone: order.phone,
      total: order.total,
    });
    void this.metaEvents.placed(number);
    this.push.orderPlaced({
      number,
      customerName: order.customerName,
      total: order.total,
      city: null,
      items: [],
      paidWith: label,
    });
    return true;
  }

  private async fail(
    number: string,
    status: PaymentStatus,
    reason: string | null,
    label = 'bKash',
  ): Promise<void> {
    await this.prisma.order.updateMany({ where: { number }, data: { paymentStatus: status } });
    await this.panel.cancelUnpaid(
      number,
      `${label} payment ${status}${reason ? ` (${reason})` : ''}`,
    );
  }

  /** Asks the order's gateway for the payment's state and records a completed one. */
  private async lookUp(
    o: { number: string; paymentMethod: string; paymentId: string | null },
    via: string,
  ): Promise<'paid' | 'unpaid' | 'unknown'> {
    try {
      if (o.paymentMethod === 'nagad') {
        if (!o.paymentId) return 'unpaid';
        const r = await (
          await this.gateways.nagadApi({ requireEnabled: false })
        ).verify(o.paymentId);
        return (await this.applyNagad(o.number, r, via)) ? 'paid' : 'unpaid';
      }
      if (o.paymentMethod === 'sslcommerz') {
        const r = await (
          await this.gateways.sslApi({ requireEnabled: false })
        ).findByTranId(o.number);
        return (await this.applySsl(o.number, r, via)) ? 'paid' : 'unpaid';
      }
      if (!o.paymentId) return 'unpaid';
      const r = await (await this.bkash.api({ requireEnabled: false })).queryPayment(o.paymentId);
      return (await this.applyResult(o.number, r, via)) ? 'paid' : 'unpaid';
    } catch {
      return 'unknown';
    }
  }

  /** Every few minutes: online payments nobody came back for are checked and settled. */
  async sweep(now = new Date()): Promise<number> {
    const stale = await this.prisma.order.findMany({
      where: {
        paymentMethod: { in: [...ONLINE_METHODS] },
        paymentStatus: { in: ['pending', 'processing'] },
        createdAt: { lt: new Date(now.getTime() - ABANDONED_MS) },
      },
      select: { number: true, paymentId: true, paymentMethod: true },
      take: 50,
    });
    for (const o of stale) {
      const state = await this.lookUp(o, 'checked later');
      // gateway unreachable (or its keys removed): try again next time
      if (state === 'unknown') continue;
      if (state === 'unpaid') {
        const label = ONLINE_METHOD_LABELS[o.paymentMethod as OnlineMethod] ?? 'Online';
        await this.fail(o.number, 'cancelled', 'not paid within 30 minutes', label);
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
        onlineAmount: true,
        total: true,
      },
    });
    if (!o) throw new NotFoundException('Order not found');
    const manual = isManualMethod(o.paymentMethod);
    const online =
      (ONLINE_METHODS as readonly string[]).includes(o.paymentMethod) && Boolean(o.paymentId);
    return {
      method: o.paymentMethod,
      status: (o.paymentStatus as PaymentStatus | null) ?? null,
      paymentId: o.paymentId,
      trxId: o.paymentReference,
      account: o.paymentAccount,
      canCheck: online && o.paymentStatus !== 'refunded',
      // refunds from here: bKash only (Nagad and SSLCommerz refunds are made in their panels)
      canRefund:
        online &&
        o.paymentMethod === 'bkash' &&
        o.paymentStatus === 'paid' &&
        Boolean(o.paymentReference),
      canConfirm: manual,
      amount: manual ? (o.onlineAmount ?? o.total) : null,
    };
  }

  /**
   * Send Money: staff checked the TrxID in the bKash / Nagad app. Received = paid (the amount
   * becomes the advance, so the courier collects nothing more for it); not received = failed
   * (advance back to 0, the order stays for staff to call the customer).
   */
  async confirmManual(
    number: string,
    received: boolean,
    actor: AdminUser,
  ): Promise<{ message: string; info: OrderPaymentInfo }> {
    const o = await this.prisma.order.findUnique({
      where: { number },
      select: {
        id: true,
        total: true,
        onlineAmount: true,
        paymentMethod: true,
        paymentStatus: true,
        paymentReference: true,
      },
    });
    if (!o) throw new NotFoundException('Order not found');
    if (!isManualMethod(o.paymentMethod)) {
      throw new BadRequestException(['This order was not paid by Send Money.']);
    }
    const wallet = MANUAL_WALLETS[o.paymentMethod].label;
    const amount = Math.min(o.onlineAmount ?? o.total, o.total);
    const status = received ? 'paid' : 'failed';
    if (o.paymentStatus !== status) {
      await this.prisma.$transaction([
        this.prisma.order.update({
          where: { id: o.id },
          data: { paymentStatus: status, advance: received ? amount : 0 },
        }),
        this.prisma.orderEvent.create({
          data: {
            orderId: o.id,
            kind: 'payment',
            actorId: actor.id,
            actorName: actor.name,
            text: received
              ? `${wallet} Send Money received: ৳${amount} (TrxID ${o.paymentReference ?? '—'})`
              : `${wallet} Send Money not found (TrxID ${o.paymentReference ?? '—'})`,
          },
        }),
      ]);
      this.logger.log('send money checked', { orderId: o.id, received, staffId: actor.id });
    }
    return {
      message: received
        ? `Marked paid: ৳${amount} by ${wallet}.`
        : `Marked not received. Call the customer before sending the parcel.`,
      info: await this.info(number),
    };
  }

  /** "Check payment": asks the order's gateway and fixes our record when it differs. */
  async check(
    number: string,
    actor: AdminUser,
  ): Promise<{ message: string; info: OrderPaymentInfo }> {
    const o = await this.prisma.order.findUnique({
      where: { number },
      select: { number: true, paymentId: true, paymentStatus: true, paymentMethod: true },
    });
    if (!o?.paymentId || !(ONLINE_METHODS as readonly string[]).includes(o.paymentMethod)) {
      throw new BadRequestException(['This order has no online payment.']);
    }
    const label = ONLINE_METHOD_LABELS[o.paymentMethod as OnlineMethod];
    if (o.paymentStatus === 'paid') {
      return {
        message: `${label}: this payment is recorded as paid.`,
        info: await this.info(number),
      };
    }
    const state = await this.lookUp(o, `checked by ${actor.name}`);
    if (state === 'unknown') {
      throw new UnprocessableEntityException([`${label}: no answer. Please try again.`]);
    }
    return {
      message:
        state === 'paid'
          ? `${label} says this payment is completed. The order is now marked paid.`
          : `${label} has no completed payment for this order.`,
      info: await this.info(number),
    };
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
  async stats(
    views: Pick<PaymentSettingsView, 'bkash' | 'nagad' | 'sslcommerz' | 'manual'>,
  ): Promise<PaymentSettingsView> {
    const since = new Date(Date.now() - 30 * 24 * 3600_000);
    const rows = await this.prisma.order.groupBy({
      by: ['paymentStatus'],
      where: { paymentMethod: { in: [...ONLINE_METHODS] }, createdAt: { gte: since } },
      _count: { _all: true },
      _sum: { total: true },
    });
    const of = (s: string) => rows.find((r) => r.paymentStatus === s);
    return {
      ...views,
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
