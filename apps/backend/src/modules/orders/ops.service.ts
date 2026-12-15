import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import {
  type ActivityType,
  type AdminUser,
  BD_MOBILE,
  type FraudCheckerPage,
  type FraudLookup,
  type OrderStatusName,
  type SecurityOverview,
  type SecuritySettings,
  type ShipmentsPage,
  type RankingPeriod,
  type RankingSheet,
  type TeamAgent,
  type TeamBoard,
  type TeamPeriod,
  TO_CONFIRM_STATUSES,
} from '@ehans/shared';
import { OrderStatus } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuthService } from '../auth/auth.service.js';
import { CourierService } from '../couriers/courier.service.js';
import { FraudService } from '../fraud/fraud.service.js';
import { SmsService } from '../sms/sms.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { addDays, addMonths, bucketKey, dhakaDay, startOfDay, startOfMonth } from './dhaka-time.js';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
/** "November 2026" for the Dhaka month of an instant. */
const monthLabel = (d: Date) => {
  const [y, m] = bucketKey(d, 'month').split('-');
  return `${MONTHS[Number(m) - 1]} ${y}`;
};
import { COURIER_NAMES, OrderPanelService } from './order-panel.service.js';

const fromDb = (s: OrderStatus) => s.toLowerCase() as OrderStatusName;
/** The courier keeps 1% of the cash it collects (the demo's COD fee). */
const COD_FEE = 0.01;
const TO_CONFIRM_DB = TO_CONFIRM_STATUSES.map((s) => s.toUpperCase() as OrderStatus);

/** What an order event counts as on Team activity (from the event kind and its text). */
/** What an order event counts as (team activity, dashboard race). */
export function classifyActivity(
  kind: string,
  text: string,
): { type: ActivityType; credit?: 'confirmed' | 'ready' | 'cancelled' | 'fake' | 'blocked' } {
  if (kind === 'created') return { type: 'order' };
  if (kind === 'courier') return { type: 'courier' };
  if (kind === 'edited') return { type: 'edit' };
  if (kind === 'assigned') return { type: 'assign' };
  if (kind === 'blocked') return { type: 'block', credit: 'blocked' };
  // "Purchase sent to Facebook …": never a confirm / ready credit, whatever status it names
  if (kind === 'tracking') return { type: 'status' };
  if (/^Confirmed|Status set to Confirmed/.test(text))
    return { type: 'status', credit: 'confirmed' };
  if (/Ready for delivery/.test(text)) return { type: 'status', credit: 'ready' };
  if (/Status set to Cancelled/.test(text)) return { type: 'status', credit: 'cancelled' };
  if (/Status set to Fake order/.test(text)) return { type: 'status', credit: 'fake' };
  return { type: 'status' };
}

/** Courier & COD, Team activity, Fraud checker and Fraud & security (order panel pages). */
@Injectable()
export class OpsService {
  private readonly logger = new Logger(OpsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly panel: OrderPanelService,
    private readonly fraud: FraudService,
    private readonly settings: SettingsService,
    private readonly auth: AuthService,
    private readonly couriers: CourierService,
    private readonly sms: SmsService,
  ) {}

  // ---------------------------------------------------------------- Courier & COD

  async shipments(): Promise<ShipmentsPage> {
    const rows = await this.prisma.order.findMany({
      where: { courierService: { not: null } },
      orderBy: { courierSentAt: 'desc' },
      take: 300,
      select: {
        number: true,
        customerName: true,
        phone: true,
        city: true,
        courierService: true,
        consignmentId: true,
        trackingNumber: true,
        courierStatus: true,
        courierSentAt: true,
        courierFee: true,
        codAmount: true,
        total: true,
        advance: true,
        status: true,
        codSettledAt: true,
      },
    });
    const cod = (r: (typeof rows)[number]) => r.codAmount ?? Math.max(0, r.total - r.advance);
    const ids = [
      ...new Set([
        ...this.couriers.available().map((c) => c.id),
        ...rows.map((r) => r.courierService!),
      ]),
    ];
    return {
      couriers: ids.map((id) => {
        const mine = rows.filter((r) => r.courierService === id);
        const transit = mine.filter((r) => r.status === OrderStatus.SHIPPED);
        return {
          id,
          name: COURIER_NAMES[id] ?? id,
          inTransit: transit.length,
          inTransitCod: transit.reduce((n, r) => n + cod(r), 0),
          delivered: mine.filter(
            (r) => r.status === OrderStatus.DELIVERED || r.status === OrderStatus.PARTIAL,
          ).length,
          returned: mine.filter((r) => r.status === OrderStatus.RETURNED).length,
        };
      }),
      payouts: ids
        .map((id) => {
          const due = rows.filter(
            (r) =>
              r.courierService === id &&
              !r.codSettledAt &&
              (r.status === OrderStatus.DELIVERED || r.status === OrderStatus.PARTIAL),
          );
          const gross = due.reduce((n, r) => n + cod(r), 0);
          const fees = due.reduce(
            (n, r) => n + (r.courierFee ?? 0) + Math.round(cod(r) * COD_FEE),
            0,
          );
          return {
            courier: id,
            name: COURIER_NAMES[id] ?? id,
            parcels: due.length,
            cod: gross,
            fees,
            net: gross - fees,
          };
        })
        .filter((p) => p.parcels > 0),
      rows: rows.map((r) => ({
        number: r.number,
        customerName: r.customerName,
        phone: r.phone,
        district: r.city,
        courier: r.courierService!,
        courierName: COURIER_NAMES[r.courierService!] ?? r.courierService!,
        consignmentId: r.consignmentId,
        trackingCode: r.trackingNumber,
        trackingUrl: CourierService.trackingUrl(
          r.courierService!,
          r.consignmentId,
          r.trackingNumber,
          r.phone,
        ),
        courierStatus: r.courierStatus,
        sentAt: r.courierSentAt?.toISOString() ?? null,
        cod: cod(r),
        status: fromDb(r.status),
        settled: r.codSettledAt !== null,
      })),
    };
  }

  /** "Mark received": the courier paid out the COD of its delivered parcels. */
  async settle(courier: string, actor: AdminUser): Promise<number> {
    const due = await this.prisma.order.findMany({
      where: {
        courierService: courier,
        codSettledAt: null,
        status: { in: [OrderStatus.DELIVERED, OrderStatus.PARTIAL] },
      },
      select: { id: true },
    });
    if (!due.length) return 0;
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.order.updateMany({
        where: { id: { in: due.map((d) => d.id) } },
        data: { codSettledAt: now },
      }),
      this.prisma.orderEvent.createMany({
        data: due.map((d) => ({
          orderId: d.id,
          kind: 'payout',
          actorId: actor.id,
          actorName: actor.name,
          text: `COD payout received from ${COURIER_NAMES[courier] ?? courier} by ${actor.name}`,
        })),
      }),
    ]);
    this.logger.log('courier payout received', { courier, parcels: due.length, staffId: actor.id });
    return due.length;
  }

  // ---------------------------------------------------------------- Team activity

  /**
   * Staff credits from order activity between two instants (null = all time): who moved which
   * order to Ready, confirmed it, cancelled it… Each order counts once per credit and person.
   */
  private async agentCredits(from: Date | null, to: Date | null): Promise<TeamAgent[]> {
    const where = {
      actorId: { not: null },
      ...(from || to
        ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } }
        : {}),
    };
    const [staff, events, notes, lastEvents, lastNotes] = await Promise.all([
      this.prisma.user.findMany({
        where: { isAdmin: true },
        select: { id: true, name: true, avatar: true },
      }),
      this.prisma.orderEvent.findMany({
        where,
        select: {
          actorId: true,
          orderId: true,
          kind: true,
          text: true,
          order: { select: { total: true } },
        },
      }),
      this.prisma.orderNote.groupBy({
        by: ['authorId'],
        where: {
          authorId: { not: null },
          ...(from || to
            ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } }
            : {}),
        },
        _count: { _all: true },
      }),
      this.prisma.orderEvent.groupBy({
        by: ['actorId'],
        where: { actorId: { not: null } },
        _max: { createdAt: true },
      }),
      this.prisma.orderNote.groupBy({
        by: ['authorId'],
        where: { authorId: { not: null } },
        _max: { createdAt: true },
      }),
    ]);
    type Credit = 'ready' | 'confirmed' | 'cancelled' | 'fake' | 'blocked';
    const by = new Map<string, { credits: Record<Credit, Map<string, number>>; actions: number }>();
    for (const e of events) {
      const mine = by.get(e.actorId!) ?? {
        credits: {
          ready: new Map<string, number>(),
          confirmed: new Map<string, number>(),
          cancelled: new Map<string, number>(),
          fake: new Map<string, number>(),
          blocked: new Map<string, number>(),
        },
        actions: 0,
      };
      mine.actions++;
      const c = classifyActivity(e.kind, e.text).credit;
      if (c) mine.credits[c].set(e.orderId, e.order.total);
      by.set(e.actorId!, mine);
    }
    const noteCount = new Map(notes.map((n) => [n.authorId!, n._count._all]));
    const last = new Map<string, Date>();
    for (const g of [
      ...lastEvents.map((x) => [x.actorId, x._max.createdAt] as const),
      ...lastNotes.map((x) => [x.authorId, x._max.createdAt] as const),
    ]) {
      const [id, at] = g;
      if (!id || !at) continue;
      const prev = last.get(id);
      if (!prev || at > prev) last.set(id, at);
    }
    // signed in and using the admin: their sessions' last request (also counts as "last active")
    const seen = await this.auth.lastSeen(staff.map((s) => s.id));
    for (const [id, at] of seen) {
      const prev = last.get(id);
      if (!prev || at > prev) last.set(id, at);
    }
    const online = Date.now() - 15 * 60_000;
    return staff
      .map((s) => {
        const c = by.get(s.id)?.credits;
        const n = (k: Credit) => c?.[k].size ?? 0;
        const value = (...ks: Credit[]) => {
          const seen = new Map<string, number>();
          for (const k of ks) for (const [id, v] of c?.[k] ?? []) seen.set(id, v);
          return [...seen.values()].reduce((a, b) => a + b, 0);
        };
        const decided = n('ready') + n('cancelled') + n('fake');
        const at = last.get(s.id) ?? null;
        const used = seen.get(s.id);
        return {
          id: s.id,
          name: s.name,
          avatar: s.avatar,
          ready: n('ready'),
          readyValue: value('ready'),
          confirmed: n('confirmed'),
          cancelled: n('cancelled'),
          fake: n('fake'),
          blocked: n('blocked'),
          cancelledValue: value('cancelled', 'fake', 'blocked'),
          cancelRate: decided ? Math.round(((n('cancelled') + n('fake')) / decided) * 100) : 0,
          actions: (by.get(s.id)?.actions ?? 0) + (noteCount.get(s.id) ?? 0),
          lastActive: at?.toISOString() ?? null,
          online: !!used && used.getTime() > online,
        };
      })
      .sort(
        (a, b) =>
          b.ready - a.ready ||
          a.cancelRate - b.cancelRate ||
          b.confirmed - a.confirmed ||
          b.actions - a.actions,
      );
  }

  /** Team activity (client's final demo pageTeam): ranking, last 3 months' winners, lifetime. */
  async teamBoard(period: TeamPeriod, now = new Date()): Promise<TeamBoard> {
    const today = startOfDay(now);
    const tomorrow = addDays(today, 1);
    const ranges: Record<TeamPeriod, [Date, Date]> = {
      today: [today, tomorrow],
      yesterday: [addDays(today, -1), today],
      '7d': [addDays(today, -6), tomorrow],
      month: [startOfMonth(now), tomorrow],
      '3m': [addMonths(now, -2), tomorrow],
    };
    const [a, b] = ranges[period];
    const monthStarts = [3, 2, 1].map((k) => addMonths(now, -k));
    const [agents, life, firsts, ...months] = await Promise.all([
      this.agentCredits(a, b),
      this.agentCredits(null, null),
      this.prisma.orderEvent.groupBy({
        by: ['actorId'],
        where: { actorId: { not: null } },
        _min: { createdAt: true },
      }),
      ...monthStarts.map((m, i) => this.agentCredits(m, monthStarts[i + 1] ?? startOfMonth(now))),
    ]);
    const active = (xs: TeamAgent[]) =>
      xs.filter((x) => x.ready || x.confirmed || x.cancelled || x.fake || x.blocked || x.actions);
    const since = new Map(firsts.map((f) => [f.actorId, f._min.createdAt]));
    const lifeRows = active(life);
    const ids = new Set(lifeRows.map((x) => x.id));
    const pick = (x: TeamAgent | undefined) =>
      x && x.ready ? { id: x.id, name: x.name, avatar: x.avatar, ready: x.ready } : null;
    return {
      period,
      agents: agents.filter((x) => ids.has(x.id)),
      months: monthStarts.map((m, i) => ({
        label: monthLabel(m),
        winner: pick(months[i]![0]),
        second: pick(months[i]![1]),
      })),
      lifetime: lifeRows.map((x) => ({ ...x, since: since.get(x.id)?.toISOString() ?? null })),
    };
  }

  /** The printable agent ranking for a period. */
  async rankingSheet(period: RankingPeriod, now = new Date()): Promise<RankingSheet> {
    const today = startOfDay(now);
    const tomorrow = addDays(today, 1);
    const y = Number(bucketKey(now, 'month').slice(0, 4));
    const jan = (year: number) => dhakaDay(`${year}-01-01`)!;
    const short = (d: Date) => monthLabel(d).replace(/^(\w{3})\w*/, '$1');
    const ranges: Record<RankingPeriod, [Date, Date, string]> = {
      month: [startOfMonth(now), tomorrow, `${monthLabel(now)} (running month)`],
      m1: [addMonths(now, -1), startOfMonth(now), monthLabel(addMonths(now, -1))],
      '3m': [
        addMonths(now, -2),
        tomorrow,
        `Last 3 months (${short(addMonths(now, -2))} – ${short(now)})`,
      ],
      '6m': [
        addMonths(now, -5),
        tomorrow,
        `Last 6 months (${short(addMonths(now, -5))} – ${short(now)})`,
      ],
      year: [jan(y), tomorrow, `This year (${y}, so far)`],
      lastyear: [jan(y - 1), jan(y), `Last year (${y - 1})`],
      '7d': [addDays(today, -6), tomorrow, 'Last 7 days'],
      today: [today, tomorrow, 'Today'],
    };
    const [a, b, label] = ranges[period];
    const agents = await this.agentCredits(a, b);
    return {
      period,
      label,
      agents: agents.filter((x) => x.ready || x.confirmed || x.cancelled || x.fake || x.blocked),
    };
  }

  async fraudChecker(): Promise<FraudCheckerPage> {
    const [recent, waiting] = await Promise.all([
      this.fraud.recentPhones(6),
      this.prisma.order.findMany({
        where: { status: { in: TO_CONFIRM_DB } },
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: { number: true, customerName: true, phone: true },
      }),
    ]);
    const checks = await this.fraud.saved(waiting.map((w) => w.phone));
    return {
      recent,
      waiting: waiting.map((w) => ({ ...w, check: checks[w.phone] ?? null })),
      enabled: this.fraud.enabled,
      off: this.fraud.switchedOff,
    };
  }

  /** Look up any number: courier history (checked now unless fresh), our orders, block state. */
  async fraudLookup(rawPhone: string, run: boolean, fresh: boolean): Promise<FraudLookup> {
    const phone = rawPhone.replace(/[\s\-()]/g, '').replace(/^\+?88(?=01)/, '');
    if (!BD_MOBILE.test(phone))
      throw new BadRequestException(['Enter an 11-digit mobile number starting with 01.']);
    const [orders, hint] = await Promise.all([
      this.prisma.order.findMany({
        where: { phone },
        orderBy: { createdAt: 'desc' },
        take: 30,
        select: { number: true, createdAt: true, total: true, status: true, customerName: true },
      }),
      this.panel.customerHint(phone),
    ]);
    const check =
      run && this.fraud.enabled
        ? await this.fraud.check(phone, fresh)
        : await this.fraud.savedOne(phone);
    return {
      phone,
      name: orders[0]?.customerName ?? null,
      blocked: hint.blocked !== null,
      check,
      enabled: this.fraud.enabled,
      orders: orders.map((o) => ({
        number: o.number,
        createdAt: o.createdAt.toISOString(),
        total: o.total,
        status: fromDb(o.status),
      })),
    };
  }

  // ---------------------------------------------------------------- Fraud & security

  async security(): Promise<SecurityOverview> {
    const [settings, blocked, logins, failed, smsReady] = await Promise.all([
      this.settings.security(),
      this.prisma.blockedContact.groupBy({ by: ['kind'], _count: { _all: true } }),
      this.auth.loginHistory(100),
      this.auth.failedLoginsSince(new Date(Date.now() - 48 * 3600_000)),
      this.sms.ready(),
    ]);
    return {
      settings,
      blockedPhones: blocked.find((b) => b.kind === 'phone')?._count._all ?? 0,
      blockedIps: blocked.find((b) => b.kind === 'ip')?._count._all ?? 0,
      riskyOpen:
        settings.autoHoldBelow > 0 ? (await this.riskyOpen(settings.autoHoldBelow)).length : 0,
      failedLogins48h: failed,
      logins,
      smsReady,
    };
  }

  saveSecurity(input: SecuritySettings, actor: AdminUser): Promise<SecuritySettings> {
    this.logger.log('security rules saved', { staffId: actor.id });
    return this.settings.setSecurity({
      autoHoldBelow: input.autoHoldBelow,
      maxPerDay: input.maxPerDay,
      dupWindowHours: input.dupWindowHours,
      autoCheck: input.autoCheck,
      advanceRisky: input.advanceRisky,
      advanceAmount: input.advanceAmount,
      otp: input.otp,
      otpAbove: input.otpAbove,
      twoFactorStaff: input.twoFactorStaff,
      loginMaxAttempts: input.loginMaxAttempts,
      loginLockMinutes: input.loginLockMinutes,
      loginIpMax: input.loginIpMax,
    });
  }

  /** "Run on open orders": puts pending orders below the success rule on Follow up. */
  async runRules(): Promise<number> {
    const { autoHoldBelow } = await this.settings.security();
    if (autoHoldBelow <= 0) return 0;
    let held = 0;
    for (const o of await this.riskyOpen(autoHoldBelow)) {
      if (await this.panel.autoHold(o.number, o.ratio, autoHoldBelow)) held++;
    }
    return held;
  }

  /** Open orders waiting to confirm whose saved courier success is below the threshold. */
  private async riskyOpen(threshold: number) {
    const open = await this.prisma.order.findMany({
      where: { status: OrderStatus.PENDING },
      select: { number: true, phone: true },
    });
    const checks = await this.fraud.saved(open.map((o) => o.phone));
    return open
      .map((o) => ({ number: o.number, ratio: checks[o.phone]?.successRatio ?? null }))
      .filter(
        (o): o is { number: string; ratio: number } => o.ratio !== null && o.ratio < threshold,
      );
  }
}
