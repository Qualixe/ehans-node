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
  postPurchasePrice,
  districtByKey,
  ONLINE_METHOD_LABELS,
  type OnlineMethod,
  isManualMethod,
  MANUAL_METHODS,
  MANUAL_WALLETS,
  OPEN_STATUSES,
  type OrderBumpOffer,
  type PostOffer,
  type PostOfferChoice,
  postOfferBadge,
  type PostOfferSettings,
} from '@ehans/shared';
import { OrderChannel, OrderStatus } from '../../generated/prisma/client.js';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { BkashService } from '../payments/bkash.service.js';
import { GatewaysService } from '../payments/gateways.service.js';
import { SmsService } from '../sms/sms.service.js';
import { LoginThrottle } from '../auth/login-throttle.js';
import {
  CatalogCheckoutService,
  type OfferPricing,
  type ResolvedLine,
} from '../catalog/catalog-checkout.service.js';
import { CouponsService } from '../coupons/coupons.service.js';
import { bestDeliveryOffer, type LiveDeliveryOffer } from '../coupons/delivery-offers.js';
import { DeliveryOffersService } from '../coupons/delivery-offers.service.js';
import { LandingService } from '../landing/landing.service.js';
import { FraudService } from '../fraud/fraud.service.js';
import { MetaPurchaseEvents } from './meta-purchase-events.js';
import { PushService } from '../push/push.service.js';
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
    private readonly metaEvents: MetaPurchaseEvents,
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
    private readonly push: PushService,
  ) {}

  /**
   * Fraud & security "Ask for OTP above ৳…": products total of the number's open orders (not yet
   * shipped, delivered, cancelled, returned or fake), after their discounts. 0 without a valid
   * number (the quote is asked before the number is typed).
   */
  private async openValue(phone: string | null | undefined): Promise<number> {
    if (!phone || !/^01[3-9]\d{8}$/.test(phone)) return 0;
    const rules = await this.settings.security();
    if (rules.otp || rules.otpAbove <= 0) return 0;
    const sum = await this.prisma.order.aggregate({
      where: {
        phone,
        status: { in: OPEN_STATUSES.map((s) => s.toUpperCase() as OrderStatus) },
      },
      _sum: { subtotal: true, discount: true },
    });
    return Math.max(0, (sum._sum.subtotal ?? 0) - (sum._sum.discount ?? 0));
  }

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
      await this.catalog.resolve(input.items, {
        checkStock: !input.stockReport,
        checkLimit: !input.stockReport,
      }),
      landingOffer,
    );
    // order bump ("recommended product"): checkout page, quick checkout and landing pages; it is
    // added after the landing offer, so the page's own price never applies to it
    const offer = input.withBump
      ? await this.catalog.bumpOffer(resolved.map((l) => l.productId))
      : null;
    // with its variants and packs for the card; the line is the shopper's pick (checked again)
    const bump = offer ? await this.catalog.bumpDetails(offer) : null;
    const lines =
      input.addBump && offer
        ? [...resolved, await this.catalog.bumpChoiceLine(offer, input.bumpChoice)]
        : resolved;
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
      // the products total (bundle discounts in, coupon and delivery out), the same as place()
      otpRequired: await this.otp.required(
        totals.subtotal - totals.bundleDiscount,
        await this.openValue(input.phone),
      ),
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
    // order bump: priced again here, never taken from the browser
    let lines = base;
    if (input.addBump) {
      const bump = await this.catalog.bumpOffer(base.map((l) => l.productId));
      if (!bump) {
        throw new BadRequestException([
          'The special offer is no longer available. Please check your order and try again.',
        ]);
      }
      lines = [...base, await this.catalog.bumpChoiceLine(bump, input.bumpChoice)];
    }
    const couponCode = input.couponCode?.trim() || null;
    const token = randomBytes(24).toString('base64url');
    const deliveryOffers = await this.deliveryOffers.live();
    // Fraud & security: a risky number pays an advance online first (priced like the quote)
    const preview = totalsFor(lines, district.key, store, null, {
      offers: deliveryOffers,
      landingPageId,
    });
    // Fraud & security: the phone confirmed by an SMS code (every order, or above the amount)
    if (
      await this.otp.required(
        preview.subtotal - preview.bundleDiscount,
        await this.openValue(input.phone),
      )
    ) {
      this.otp.assertVerified(input.phone, input.otpCode);
    }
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
              bundleTitle: l.bundleTitle ?? null,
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
    // the shopper finished on their own: their draft is not an incomplete checkout any more
    // (only staff-made orders count as recovered)
    await this.incomplete.completedBy(input.sessionKey).catch(() => undefined);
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
    // admin app: push to staff who see orders (Send Money asks them to check the TrxID)
    this.push.orderPlaced({
      number: order.number,
      customerName: input.customerName,
      total: totals.total,
      city: district.name,
      items: lines.map((l) => ({ name: l.name, quantity: l.quantity, image: l.image })),
      sendMoney:
        manual && trxId ? { wallet: method === 'nagad_manual' ? 'Nagad' : 'bKash', trxId } : null,
    });
    // Marketing → Tracking: server-side Purchase (Meta Conversions API) when it is sent at
    // order time; "when confirmed / delivered" waits for the order panel
    void this.metaEvents.placed(order.number, { ip: ip ?? null });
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
  /** The order behind a confirmation link (number + secret token, 30 days), or 404. */
  private async linkedOrder(number: string, token: string) {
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
    return order;
  }

  /**
   * The thank-you offer can still change the order: our team hasn't confirmed it yet and it is
   * cash on delivery (nothing paid online that a new total would contradict).
   */
  private static postOfferOpen(order: {
    status: OrderStatus;
    paymentMethod: string;
    paymentStatus: string | null;
  }): boolean {
    return (
      order.status === OrderStatus.PENDING &&
      order.paymentMethod === 'cod' &&
      order.paymentStatus === null
    );
  }

  /**
   * The product the thank-you page offers for this order, at the thank-you price: the checkout
   * offer of what was ordered (most expensive product first), else a cross-sell of it; else one of the best sellers of the last 90 days; else any product in
   * stock. The fallback pick looks random but is fixed per order (seeded by the order number),
   * so the product shown is the one that gets added.
   */
  private async postOfferFor(order: {
    number: string;
    items: { productId: string | null }[];
  }): Promise<{ offer: PostOffer; settings: PostOfferSettings } | null> {
    const store = await this.settings.postOffer();
    if (!store.enabled) return null;
    const ordered = order.items.map((i) => i.productId).filter((id): id is string => id !== null);
    // product form → Thank-you offer of what was ordered (at its own percent, else the store's)
    let own: { offer: OrderBumpOffer; percent: number } | null = null;
    for (const choice of await this.catalog.postOfferChoices(ordered)) {
      const percent = choice.percent ?? store.percent;
      const offer = await this.catalog.offerFromProducts(
        [choice.productId],
        ordered,
        (price) => postPurchasePrice(price, percent),
        { fullPrice: percent === 0 },
      );
      if (offer) {
        own = { offer, percent };
        break;
      }
    }
    // the percent this offer is priced at (adding it uses the same pick and percent)
    const settings: PostOfferSettings = own ? { ...store, percent: own.percent } : store;
    const offer =
      own?.offer ??
      (await this.pickPostOffer(
        order,
        settings.productId,
        (price) => postPurchasePrice(price, settings.percent),
        // no extra discount: offered at the regular price, showing the product's own saving
        { fullPrice: settings.percent === 0 },
      ));
    if (!offer) return null;
    const details = await this.catalog.postOfferDetails(offer, settings.percent, true); // Bundle & Save packs are always offered
    return {
      offer: {
        ...details,
        badge: postOfferBadge(settings.badge, settings.percent),
        badgeText: settings.badge,
      },
      settings,
    };
  }

  /**
   * Which product: the one chosen in Marketing → Discounts → Thank-you offer (unless it was
   * ordered, is hidden or out of stock), else the automatic pick below.
   */
  private async pickPostOffer(
    order: { number: string; items: { productId: string | null }[] },
    productId: string | null,
    priceOf: (price: number) => number,
    pricing: OfferPricing = {},
  ): Promise<OrderBumpOffer | null> {
    const ordered = order.items.map((i) => i.productId).filter((id): id is string => id !== null);
    if (productId) {
      const chosen = await this.catalog.offerFromProducts([productId], ordered, priceOf, pricing);
      if (chosen) return chosen;
    }
    const related =
      (await this.catalog.bumpOffer(ordered, priceOf, pricing)) ??
      (await this.catalog.crossSellOffer(ordered, priceOf, pricing));
    if (related) return related;
    const best = await this.prisma.orderItem.groupBy({
      by: ['productId'],
      where: {
        productId: { not: null },
        order: {
          createdAt: { gte: new Date(Date.now() - 90 * 24 * 3600_000) },
          status: { notIn: [OrderStatus.CANCELLED, OrderStatus.RETURNED, OrderStatus.FAKE] },
        },
      },
      _sum: { quantity: true },
      orderBy: { _sum: { quantity: 'desc' } },
      take: 12,
    });
    const top = best.map((b) => b.productId).filter((id): id is string => id !== null);
    const fromBest = await this.catalog.offerFromProducts(
      seededShuffle(top, order.number),
      ordered,
      priceOf,
      pricing,
    );
    if (fromBest) return fromBest;
    return this.catalog.offerFromProducts(
      seededShuffle(await this.catalog.inStockProductIds(), order.number),
      ordered,
      priceOf,
      pricing,
    );
  }

  async confirmation(number: string, token: string): Promise<OrderConfirmation> {
    const order = await this.linkedOrder(number, token);
    const open = CheckoutService.postOfferOpen(order);
    // offered until the shopper answers; once added the line shows in the items instead
    const postOffer =
      open && order.postOffer === null && !order.items.some((i) => i.postPurchase)
        ? ((await this.postOfferFor(order))?.offer ?? null)
        : null;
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
        bundleTitle: i.bundleTitle,
        image: i.productId ? (images.get(i.productId) ?? null) : null,
        unitPrice: i.unitPrice,
        quantity: i.quantity,
        lineTotal: i.lineTotal,
        postPurchase: i.postPurchase,
      })),
      subtotal: order.subtotal,
      discount: order.discount,
      shippingFee: order.shippingFee,
      total: order.total,
      postOffer,
      postOfferOpen: open,
    };
  }

  /**
   * Thank-you page "অর্ডারে যোগ করুন": one piece of the offered product goes into the same
   * parcel at the thank-you price. Stock is reserved; delivery stays the same.
   */
  async addPostOffer(
    number: string,
    token: string,
    choice: PostOfferChoice = {},
  ): Promise<OrderConfirmation> {
    const order = await this.linkedOrder(number, token);
    if (!CheckoutService.postOfferOpen(order)) {
      throw new BadRequestException([
        'This order is already being processed. Please call us to add a product.',
      ]);
    }
    if (order.postOffer === 'added') return this.confirmation(number, token);
    const picked = await this.postOfferFor(order);
    if (!picked) throw new BadRequestException(['This offer is no longer available.']);
    const line = await this.catalog.postOfferLine(
      picked.offer,
      choice,
      picked.settings.percent,
      true, // Bundle & Save packs are always offered
    );
    await this.prisma.$transaction(async (tx) => {
      // one answer per order, and only while it is still pending (two taps can't add it twice)
      const claimed = await tx.order.updateMany({
        where: {
          id: order.id,
          status: OrderStatus.PENDING,
          OR: [{ postOffer: null }, { postOffer: 'declined' }],
        },
        data: {
          postOffer: 'added',
          subtotal: { increment: line.lineSubtotal },
          total: { increment: line.lineSubtotal },
        },
      });
      if (!claimed.count) {
        throw new BadRequestException(['This order can no longer be changed here.']);
      }
      await this.catalog.reserve(tx, [line]);
      await tx.orderItem.create({
        data: {
          orderId: order.id,
          productId: line.productId,
          variantId: line.variantId,
          productName: line.name,
          variantTitle: line.variantTitle,
          bundleTitle: line.bundleTitle ?? null,
          unitPrice: line.unitPrice,
          quantity: line.quantity,
          lineTotal: line.lineSubtotal,
          postPurchase: true,
        },
      });
      await tx.orderEvent.create({
        data: {
          orderId: order.id,
          kind: 'edited',
          actorName: 'Customer',
          text: `Added from the thank-you offer: ${line.name}${line.variantTitle ? ` (${line.variantTitle})` : ''}${line.quantity > 1 ? ` × ${line.quantity}` : ''} at ৳${line.lineSubtotal}`,
        },
      });
    });
    this.logger.log('thank-you offer added', {
      orderId: order.id,
      price: line.lineSubtotal,
      quantity: line.quantity,
    });
    return this.confirmation(number, token);
  }

  /** "ভুল করে যোগ হয়েছে? সরিয়ে দিন": takes the offer line back out (stock returned). */
  async undoPostOffer(number: string, token: string): Promise<OrderConfirmation> {
    const order = await this.linkedOrder(number, token);
    const item = order.items.find((i) => i.postPurchase);
    if (!item) return this.confirmation(number, token);
    if (!CheckoutService.postOfferOpen(order)) {
      throw new BadRequestException([
        'This order is already being processed. Please call us to remove a product.',
      ]);
    }
    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.order.updateMany({
        where: { id: order.id, status: OrderStatus.PENDING, postOffer: 'added' },
        data: {
          // as the demo: taken back out = answered, the offer isn't shown again
          postOffer: 'declined',
          subtotal: { decrement: item.lineTotal },
          total: { decrement: item.lineTotal },
        },
      });
      if (!claimed.count) {
        throw new BadRequestException(['This order can no longer be changed here.']);
      }
      await tx.orderItem.delete({ where: { id: item.id } });
      if (item.productId) {
        await this.catalog.release(tx, [
          {
            productId: item.productId,
            variantId: item.variantId,
            name: item.productName,
            quantity: item.quantity,
          },
        ]);
      }
      await tx.orderEvent.create({
        data: {
          orderId: order.id,
          kind: 'edited',
          actorName: 'Customer',
          text: `Removed the thank-you offer: ${item.productName}`,
        },
      });
    });
    this.logger.log('thank-you offer removed', { orderId: order.id });
    return this.confirmation(number, token);
  }

  /** "না, ধন্যবাদ": the offer isn't shown again for this order. */
  async declinePostOffer(number: string, token: string): Promise<OrderConfirmation> {
    const order = await this.linkedOrder(number, token);
    await this.prisma.order.updateMany({
      where: { id: order.id, postOffer: null },
      data: { postOffer: 'declined' },
    });
    return this.confirmation(number, token);
  }
}

/** The same "random" order for the same seed (FNV-1a + a small LCG): stable per order. */
export function seededShuffle<T>(list: T[], seed: string): T[] {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    const j = h % (i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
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
