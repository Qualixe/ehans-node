import { randomBytes, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  type AppliedCoupon,
  type CheckoutQuote,
  type CheckoutQuoteRequest,
  type OrderConfirmation,
  type OrderStatusName,
  type PlacedOrder,
  type PlaceOrderRequest,
  type DeliveryFees,
  deliveryFee,
  advanceFor,
  districtByKey,
  ONLINE_METHOD_LABELS,
  type OnlineMethod,
  isManualMethod,
  MANUAL_METHODS,
  MANUAL_WALLETS,
} from '@ehans/shared';
import { OrderChannel } from '../../generated/prisma/client.js';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { BkashService } from '../payments/bkash.service.js';
import { GatewaysService } from '../payments/gateways.service.js';
import { SmsService } from '../sms/sms.service.js';
import { LoginThrottle } from '../auth/login-throttle.js';
import { CatalogCheckoutService, type ResolvedLine } from '../catalog/catalog-checkout.service.js';
import { CouponsService } from '../coupons/coupons.service.js';
import { bestDeliveryOffer, type LiveDeliveryOffer } from '../coupons/delivery-offers.js';
import { DeliveryOffersService } from '../coupons/delivery-offers.service.js';
import { LandingService } from '../landing/landing.service.js';
import { FraudService } from '../fraud/fraud.service.js';
import { MetaCapiService } from '../settings/meta-capi.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { CheckoutOtpService } from './checkout-otp.service.js';
import { IncompleteService } from './incomplete.service.js';
import { OrderPanelService } from './order-panel.service.js';
import { OrderPaymentsService } from './order-payments.service.js';
import { bucketKey } from './dhaka-time.js';

/** Confirmation links work for 30 days (glowy: temporarySignedRoute addDays(30)). */
const LINK_DAYS = 30;
const NUMBER_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Order number like glowy's (GL + yymmdd + 5 random): EH + yymmdd (Dhaka) + 5 random. */
export function orderNumber(now = new Date()): string {
  const ymd = bucketKey(now, 'day').replace(/-/g, '').slice(2);
  const bytes = randomBytes(5);
  return `EH${ymd}${[...bytes].map((b) => NUMBER_ALPHABET[b % NUMBER_ALPHABET.length]).join('')}`;
}

/** Products total after bundle discounts: what coupons are measured and taken off against. */
export const merchandiseOf = (lines: ResolvedLine[]) =>
  lines.reduce((n, l) => n + l.lineSubtotal - l.lineDiscount, 0);

/**
 * Totals for priced lines (glowy QuickCheckout::totals, with ehans' bundle discounts and an
 * optional coupon, applied after the bundles).
 */
export function totalsFor(
  lines: ResolvedLine[],
  district: string | null | undefined,
  fees: DeliveryFees,
  coupon: AppliedCoupon | null = null,
  delivery: { offers: LiveDeliveryOffer[]; landingPageId?: string | null } = { offers: [] },
) {
  const subtotal = lines.reduce((n, l) => n + l.lineSubtotal, 0);
  const bundleDiscount = lines.reduce((n, l) => n + l.lineDiscount, 0);
  const discount = bundleDiscount + (coupon?.discount ?? 0);
  const freeShipping = lines.some((l) => l.freeDelivery) || Boolean(coupon?.freeShipping);
  const zone = district ? (districtByKey(district)?.zone ?? null) : null;
  let shipping = freeShipping || !zone ? 0 : deliveryFee(zone, fees);
  // a delivery offer (Marketing → Discounts) can lower the charge
  let deliveryOffer: { id: string; name: string } | null = null;
  if (zone && shipping > 0 && delivery.offers.length) {
    const best = bestDeliveryOffer(delivery.offers, {
      productIds: lines.map((l) => l.productId),
      merchandise: merchandiseOf(lines),
      zone,
      landingPageId: delivery.landingPageId ?? null,
      normalFee: shipping,
    });
    if (best) {
      shipping = best.fee;
      deliveryOffer = { id: best.offer.id, name: best.offer.name };
    }
  }
  return {
    subtotal,
    discount,
    bundleDiscount,
    freeShipping,
    deliveryOffer,
    zone,
    shipping,
    total: subtotal - discount + shipping,
  };
}

/**
 * A landing page's offer price: its product is charged that price instead of the catalog price
 * and Bundle & Save (other lines, e.g. the upsell add-on, keep their catalog price).
 */
export function applyOffer(
  lines: ResolvedLine[],
  offer: { productId: string | null; offerPrice: number | null } | null,
): ResolvedLine[] {
  if (!offer?.productId || offer.offerPrice === null) return lines;
  return lines.map((l) =>
    l.productId === offer.productId
      ? {
          ...l,
          unitPrice: offer.offerPrice!,
          lineSubtotal: offer.offerPrice! * l.quantity,
          discountPercent: 0,
          lineDiscount: 0,
          freeDelivery: false,
        }
      : l,
  );
}

/** Storefront checkout: quotes, placing orders, the customer's confirmation page. */
@Injectable()
export class CheckoutService {
  private readonly logger = new Logger(CheckoutService.name);
  /** glowy: throttle:10,1 on order routes, per client IP */
  private readonly throttle = new LoginThrottle(10, 60_000);

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogCheckoutService,
    private readonly fraud: FraudService,
    private readonly panel: OrderPanelService,
    private readonly settings: SettingsService,
    private readonly capi: MetaCapiService,
    private readonly incomplete: IncompleteService,
    private readonly coupons: CouponsService,
    private readonly deliveryOffers: DeliveryOffersService,
    private readonly landing: LandingService,
    private readonly sms: SmsService,
    private readonly bkash: BkashService,
    private readonly gateways: GatewaysService,
    private readonly payments: OrderPaymentsService,
    private readonly config: ConfigService<Env, true>,
    private readonly otp: CheckoutOtpService,
  ) {}

  /**
   * Fraud & security "Ask advance from risky customers": the taka a number must pay online
   * before ordering, or null. Risky = courier success below the hold %, from the saved BD
   * Courier check (fetched once if missing). Off when no online payment is switched on, or the
   * check can't be made: a rule that can't be met never blocks an order.
   */
  private async riskAdvance(phone: string | null | undefined, shipping: number, total: number) {
    const rules = await this.settings.security();
    if (!rules.advanceRisky || rules.autoHoldBelow <= 0) return null;
    if (!phone || !/^01[3-9]\d{8}$/.test(phone)) return null;
    const online =
      (await this.bkash.enabled()) ||
      (await this.gateways.nagadEnabled()) ||
      (await this.gateways.sslEnabled()) ||
      (await this.gateways.manualEnabled());
    if (!online) return null;
    let ratio: number | null;
    try {
      ratio = (await this.fraud.check(phone)).successRatio;
    } catch {
      return null;
    }
    // a number with no parcels yet is new, not risky
    if (ratio === null || ratio >= rules.autoHoldBelow) return null;
    const amount = Math.min(rules.advanceAmount || shipping, total);
    return amount > 0 ? amount : null;
  }

  async quote(input: CheckoutQuoteRequest): Promise<CheckoutQuote> {
    const landingOffer = await this.landing.offer(input.landingPageId);
    const resolved = applyOffer(
      // stockReport: lines above the stock are priced too (each carries `stock`); ordering checks
      await this.catalog.resolve(input.items, { checkStock: !input.stockReport }),
      landingOffer,
    );
    // cart checkout order bump (never on a landing page's own offer)
    const bump =
      input.withBump && !landingOffer
        ? await this.catalog.bumpOffer(resolved.map((l) => l.productId))
        : null;
    const lines = input.addBump && bump ? [...resolved, this.catalog.bumpLine(bump)] : resolved;
    let coupon: AppliedCoupon | null = null;
    let couponError: string | null = null;
    if (input.couponCode?.trim()) {
      const result = await this.coupons.check(
        input.couponCode,
        merchandiseOf(lines),
        input.phone ?? null,
      );
      if ('applied' in result) coupon = result.applied;
      else couponError = result.error;
    }
    const totals = totalsFor(lines, input.district, await this.settings.store(), coupon, {
      offers: await this.deliveryOffers.live(),
      landingPageId: landingOffer?.id ?? null,
    });
    return {
      lines: lines.map((line) => {
        const { freeDelivery, preorder, stock, ...rest } = line;
        void freeDelivery;
        // pre-order products sell past their stock: no "only N left" warning for them
        return preorder ? rest : { ...rest, stock };
      }),
      ...totals,
      coupon,
      couponError,
      otpRequired: await this.otp.required(),
      // the advance needs the delivery charge, so only once a district is chosen
      advanceRequired: totals.zone
        ? await this.riskAdvance(input.phone, totals.shipping, totals.total)
        : null,
      bump,
    };
  }

  async place(
    input: PlaceOrderRequest,
    ip: string | undefined,
    userId: string | null = null,
  ): Promise<PlacedOrder> {
    const store = await this.settings.store();
    if (store.status !== 'live') {
      throw new BadRequestException([
        `Online ordering is paused right now. Please call ${store.phone} to order.`,
      ]);
    }
    const key = ip ?? 'unknown';
    const wait = this.throttle.retryAfter(key);
    if (wait > 0) {
      throw new HttpException(
        `Too many orders from your network. Please try again in ${wait} seconds.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    this.throttle.hit(key);

    // Fraud & security: most orders one number may place per day
    const rules = await this.settings.security();
    if (rules.maxPerDay > 0) {
      const today = await this.prisma.order.count({
        where: { phone: input.phone, createdAt: { gte: new Date(Date.now() - 24 * 3600_000) } },
      });
      if (today >= rules.maxPerDay) {
        throw new BadRequestException([
          "This number has reached today's order limit. Please call us to order.",
        ]);
      }
    }

    // the order panel's block list (phone or network)
    if (await this.panel.isBlocked(input.phone, ip)) {
      throw new BadRequestException(["We can't take this order online. Please call us to order."]);
    }
    const district = districtByKey(input.district);
    if (!district) throw new BadRequestException(['Please choose your district.']);
    // Fraud & security: the phone confirmed by an SMS code
    if (await this.otp.required()) this.otp.assertVerified(input.phone, input.otpCode);
    // Settings → Payments: pay online (bKash, Nagad, SSLCommerz), else cash on delivery
    const method = input.paymentMethod ?? 'cod';
    // Send Money: the shopper already sent the total from their app and typed the TrxID
    const manual = isManualMethod(method);
    const trxId = manual ? (input.trxId ?? '').trim().toUpperCase() : null;
    const paysOnline = method !== 'cod' && !manual;
    if (manual) {
      const wallet = MANUAL_WALLETS[method].label;
      if (!(await this.gateways.manualWallet(method))) {
        throw new BadRequestException([
          `${wallet} Send Money is unavailable right now. Please choose cash on delivery.`,
        ]);
      }
      const used = await this.prisma.order.count({
        where: { paymentReference: trxId, paymentMethod: { in: [...MANUAL_METHODS] } },
      });
      if (used) {
        throw new BadRequestException([
          'This transaction ID (TrxID) was already used for another order. Please check it.',
        ]);
      }
    }
    if (paysOnline) {
      const label = ONLINE_METHOD_LABELS[method];
      const on =
        method === 'nagad'
          ? await this.gateways.nagadEnabled()
          : method === 'sslcommerz'
            ? await this.gateways.sslEnabled()
            : await this.bkash.enabled();
      if (!on) {
        throw new BadRequestException([
          `${label} payment is unavailable right now. Please choose cash on delivery.`,
        ]);
      }
      if (
        !allowedReturnUrl(
          input.paymentReturnUrl,
          this.config.get('CORS_ORIGINS', { infer: true }),
          this.config.get('NODE_ENV', { infer: true }) === 'production',
          method,
        )
      ) {
        throw new BadRequestException([
          `We could not start the ${label} payment. Please reload the page and try again.`,
        ]);
      }
    }
    // only a live landing page tags the order (a stale or made-up id makes it a plain web order)
    const offer = await this.landing.offer(input.landingPageId);
    const landingPageId = offer?.id ?? null;
    const base = applyOffer(await this.catalog.resolve(input.items), offer);
    // cart checkout order bump: priced again here, never taken from the browser
    let lines = base;
    if (input.addBump && !offer) {
      const bump = await this.catalog.bumpOffer(base.map((l) => l.productId));
      if (!bump) {
        throw new BadRequestException([
          'The special offer is no longer available. Please check your order and try again.',
        ]);
      }
      lines = [...base, this.catalog.bumpLine(bump)];
    }
    const couponCode = input.couponCode?.trim() || null;
    const token = randomBytes(24).toString('base64url');
    const deliveryOffers = await this.deliveryOffers.live();
    // Fraud & security: a risky number pays an advance online first (priced like the quote)
    const preview = totalsFor(lines, district.key, store, null, {
      offers: deliveryOffers,
      landingPageId,
    });
    const advance = await this.riskAdvance(input.phone, preview.shipping, preview.total);
    if (advance && !paysOnline && !manual) {
      throw new BadRequestException([
        `Please pay ৳${advance} in advance online to place this order. The rest is cash on delivery.`,
      ]);
    }
    /** taka paid online now: the plan, never less than the advance asked */
    const onlineFor = (total: number) => {
      if (!paysOnline) return null;
      if (advance && input.advanceOnly) return Math.min(advance, total);
      return Math.max(advanceFor(total, input.paymentPlan ?? 100), Math.min(advance ?? 0, total));
    };

    const { order, totals } = await this.prisma.$transaction(async (tx) => {
      await this.catalog.reserve(tx, lines);
      // checked again under a lock: the last use of a coupon goes to one order only
      const hold = couponCode
        ? await this.coupons.apply(tx, couponCode, merchandiseOf(lines), input.phone)
        : null;
      const totals = totalsFor(lines, district.key, store, hold?.applied ?? null, {
        offers: deliveryOffers,
        landingPageId,
      });
      let number = orderNumber();
      while (await tx.order.findUnique({ where: { number }, select: { id: true } })) {
        number = orderNumber();
      }
      const created = await tx.order.create({
        data: {
          number,
          accessToken: token,
          userId,
          customerName: input.customerName.trim(),
          phone: input.phone,
          email: input.email || null,
          billingName: input.billing?.name.trim() || null,
          billingPhone: input.billing ? input.billing.phone : null,
          billingEmail: input.billing?.email || null,
          billingAddress: input.billing?.address.trim() || null,
          address: input.address.trim(),
          city: district.name,
          shippingZone: district.zone,
          note: input.note?.trim() || null,
          paymentMethod: method,
          // Send Money waits for staff to find the TrxID in the app (order page → Mark received)
          paymentStatus: paysOnline ? 'pending' : manual ? 'unverified' : null,
          paymentReference: trxId,
          // the part paid on bKash now (the rest is cash on delivery); Send Money = all of it
          onlineAmount: manual ? totals.total : onlineFor(totals.total),
          channel: OrderChannel.DIRECT,
          source: landingPageId ? 'Landing page' : 'Website',
          landingPageId,
          ipAddress: ip?.slice(0, 45) ?? null,
          couponCode: hold?.applied.code ?? null,
          deliveryOfferId: totals.deliveryOffer?.id ?? null,
          subtotal: totals.subtotal,
          discount: totals.discount,
          shippingFee: totals.shipping,
          total: totals.total,
          items: {
            create: lines.map((l) => ({
              productId: l.productId,
              variantId: l.variantId,
              productName: l.name,
              variantTitle: l.variantTitle,
              unitPrice: l.unitPrice,
              quantity: l.quantity,
              lineTotal: l.lineSubtotal - l.lineDiscount,
            })),
          },
        },
        select: { id: true, number: true },
      });
      if (hold) await this.coupons.record(tx, hold, created.id, input.phone);
      if (totals.deliveryOffer) await this.deliveryOffers.recordUse(tx, totals.deliveryOffer.id);
      return { order: created, totals };
    });
    // the shopper finished: their incomplete-checkout draft is recovered
    await this.incomplete.recoveredBy(input.sessionKey, order.id).catch(() => undefined);
    this.logger.log('order placed', { orderId: order.id, mode: input.mode, total: totals.total });
    if (paysOnline) {
      // the shopper pays on the gateway's page; the SMS and the rest wait for its answer
      const redirectUrl = await this.payments.start(
        {
          number: order.number,
          total: onlineFor(totals.total) ?? totals.total,
          phone: input.phone,
          method,
          ip,
          name: input.customerName,
          email: input.email ?? null,
          address: input.address,
          city: district.name,
          product: lines.map((l) => l.name).join(', '),
        },
        input.paymentReturnUrl!,
      );
      return { number: order.number, token, redirectUrl };
    }
    // Settings → SMS: "order received" text (in the background, never blocks the order)
    void this.sms.orderEvent('placed', {
      number: order.number,
      name: input.customerName,
      phone: input.phone,
      total: totals.total,
    });
    // Marketing → Tracking: server-side Purchase (Meta Conversions API), in the background
    this.capi.purchase({
      number: order.number,
      total: totals.total,
      phone: input.phone,
      email: input.email || null,
      ip: ip ?? null,
      sourceUrl: null,
    });
    // fraud check in the background: the admin list shows it without anyone pressing Check
    if (this.fraud.enabled && rules.autoCheck) {
      void this.fraud
        .check(input.phone)
        .then(async (check) => {
          // Fraud & security: hold orders from customers with a low courier success rate
          const below =
            rules.autoHoldBelow > 0 &&
            check.successRatio !== null &&
            check.successRatio < rules.autoHoldBelow;
          if (below)
            await this.panel.autoHold(order.number, check.successRatio!, rules.autoHoldBelow);
        })
        .catch(() => {
          this.logger.warn('automatic fraud check failed', { orderId: order.id });
        });
    }
    return { number: order.number, token };
  }

  /** The confirmation page, for whoever holds the link (number + secret token, 30 days). */
  async confirmation(number: string, token: string): Promise<OrderConfirmation> {
    const order = await this.prisma.order.findUnique({
      where: { number },
      include: { items: { orderBy: { createdAt: 'asc' } } },
    });
    const expired = !order || Date.now() - order.createdAt.getTime() > LINK_DAYS * 24 * 3600_000;
    const tokenOk =
      order?.accessToken &&
      token.length === order.accessToken.length &&
      timingSafeEqual(Buffer.from(token), Buffer.from(order.accessToken));
    if (!order || expired || !tokenOk) throw new NotFoundException('Order not found');
    const images = await this.catalog.mainImages(
      order.items.map((i) => i.productId).filter((id): id is string => id !== null),
    );

    return {
      number: order.number,
      status: order.status.toLowerCase() as OrderStatusName,
      createdAt: order.createdAt.toISOString(),
      customerName: order.customerName,
      phone: order.phone,
      address: order.address,
      city: order.city,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      paymentReference: order.paymentReference,
      advance: order.advance,
      note: order.note,
      couponCode: order.couponCode,
      items: order.items.map((i) => ({
        productId: i.productId,
        name: i.productName,
        variantTitle: i.variantTitle,
        image: i.productId ? (images.get(i.productId) ?? null) : null,
        unitPrice: i.unitPrice,
        quantity: i.quantity,
        lineTotal: i.lineTotal,
      })),
      subtotal: order.subtotal,
      discount: order.discount,
      shippingFee: order.shippingFee,
      total: order.total,
    };
  }
}

/**
 * The bKash callback page must be on our own storefront: its origin is one of CORS_ORIGINS
 * (in development any localhost too), so bKash never sends a shopper somewhere else.
 */
export function allowedReturnUrl(
  url: string | null | undefined,
  origins: string[],
  production: boolean,
  method: OnlineMethod = 'bkash',
): boolean {
  if (!url) return false;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (!/^https?:$/.test(parsed.protocol) || parsed.pathname !== `/payments/${method}/callback`)
    return false;
  if (origins.includes(parsed.origin)) return true;
  return !production && ['localhost', '127.0.0.1'].includes(parsed.hostname);
}
