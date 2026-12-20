import { BadRequestException, Injectable } from '@nestjs/common';
import {
  type CashFlowDays,
  type CashFlowPage,
  categoryLabel,
  isPlCategory,
  type PlPeriod,
  type ProfitAndLoss,
  type DashboardOverview,
  type DashboardPreset,
  type DashboardRacer,
  LOW_STOCK_THRESHOLD,
  NOT_SALE_STATUSES,
  type OrderStatusName,
  type ProfitDay,
  type ReportPreset,
  type SalesReport,
  REPORT_MAX_RANGE_DAYS,
} from '@ehans/shared';
import type { OrderStatus } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CatalogCheckoutService, type ProductFacts } from '../catalog/catalog-checkout.service.js';
import { CatalogStatsService } from '../catalog/catalog-stats.service.js';
import { AccountsService } from '../accounts/accounts.service.js';
import { addDays, addMonths, bucketKey, dhakaDay, startOfDay, startOfMonth } from './dhaka-time.js';
import { classifyActivity, OpsService } from './ops.service.js';
import { OrderPanelService } from './order-panel.service.js';

const COD_FEE = 0.01;
const fromDb = (s: OrderStatus) => s.toLowerCase() as OrderStatusName;
const isSale = (s: OrderStatusName) => !NOT_SALE_STATUSES.includes(s);
export interface ProfitInput {
  status: OrderStatusName;
  total: number;
  advance: number;
  codAmount: number | null;
  courierFee: number | null;
  shippingFee: number;
  /** product cost of all lines */
  cost: number;
}

export interface OrderProfit {
  revenue: number;
  productCost: number;
  courier: number;
  returnLoss: number;
  profit: number;
}

/** Realised profit of one order (see reports.types.ts); null while it isn't delivered or returned. */
export function orderProfit(o: ProfitInput): OrderProfit | null {
  const fee = o.courierFee ?? o.shippingFee;
  if (o.status === 'delivered') {
    const courier = fee + Math.round(Math.max(0, o.total - o.advance) * COD_FEE);
    return {
      revenue: o.total,
      productCost: o.cost,
      courier,
      returnLoss: 0,
      profit: o.total - o.cost - courier,
    };
  }
  if (o.status === 'partial') {
    const collected = o.codAmount ?? Math.max(0, o.total - o.advance);
    const revenue = collected + o.advance;
    const productCost = o.total ? Math.round((o.cost * revenue) / o.total) : o.cost;
    const courier = fee + Math.round(collected * COD_FEE);
    return {
      revenue,
      productCost,
      courier,
      returnLoss: 0,
      profit: revenue - productCost - courier,
    };
  }
  if (o.status === 'returned') {
    const returnLoss = fee + Math.round(fee / 2);
    return {
      revenue: o.advance,
      productCost: 0,
      courier: 0,
      returnLoss,
      profit: o.advance - returnLoss,
    };
  }
  return null;
}

/** Days from one Dhaka day to another, both included. */
const dayCount = (first: Date, last: Date) =>
  Math.round((startOfDay(last).getTime() - startOfDay(first).getTime()) / 86_400_000) + 1;
const MONTH_NAMES = [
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
const bucketLabelMonth = (d: Date) => {
  const [y, m] = bucketKey(d, 'month').split('-');
  return `${MONTH_NAMES[Number(m) - 1]} ${y}`;
};

const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : null);

const orderSelect = {
  status: true,
  total: true,
  subtotal: true,
  discount: true,
  consignmentId: true,
  advance: true,
  codAmount: true,
  courierFee: true,
  shippingFee: true,
  city: true,
  shippingZone: true,
  phone: true,
  ipAddress: true,
  recoveredFromId: true,
  source: true,
  courierService: true,
  assignedToId: true,
  createdAt: true,
  items: {
    select: {
      productId: true,
      variantId: true,
      quantity: true,
      lineTotal: true,
      productName: true,
    },
  },
} as const;

interface Costed {
  status: OrderStatusName;
  total: number;
  subtotal: number;
  discount: number;
  advance: number;
  shippingFee: number;
  courierFee: number | null;
  /** booked with a courier */
  booked: boolean;
  city: string;
  zone: string;
  phone: string;
  ip: string | null;
  recovered: boolean;
  source: string;
  courierService: string | null;
  assignedToId: string | null;
  createdAt: Date;
  items: {
    productId: string | null;
    name: string;
    quantity: number;
    lineTotal: number;
    cost: number;
  }[];
  pl: OrderProfit | null;
  /** sold lines without a cost per item */
  missing: number;
}

/** Dashboard and Reports (demo pageDashboard / pageReports) from real orders only. */
@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogCheckoutService,
    private readonly stats: CatalogStatsService,
    private readonly panel: OrderPanelService,
    private readonly ops: OpsService,
    private readonly accounts: AccountsService,
  ) {}

  /** Orders placed since `from`, with product cost and realised profit. */
  private async orders(
    from: Date,
    until?: Date,
  ): Promise<{ orders: Costed[]; facts: Map<string, ProductFacts>; missingCost: number }> {
    const rows = await this.prisma.order.findMany({
      where: { createdAt: { gte: from, ...(until ? { lt: until } : {}) } },
      orderBy: { createdAt: 'asc' },
      select: orderSelect,
    });
    const facts = await this.catalog.reportFacts(
      rows.flatMap((o) =>
        o.items.map((i) => i.productId).filter((id): id is string => Boolean(id)),
      ),
    );
    let missingCost = 0;
    const orders = rows.map((o) => {
      const status = fromDb(o.status);
      let missing = 0;
      const items = o.items.map((i) => {
        const f = i.productId ? facts.get(i.productId) : undefined;
        const unit = f
          ? ((i.variantId ? f.variantCost.get(i.variantId) : undefined) ?? f.defaultCost)
          : null;
        if (unit === null && isSale(status)) {
          missingCost++;
          missing++;
        }
        return {
          productId: i.productId,
          name: f?.name ?? i.productName,
          quantity: i.quantity,
          lineTotal: i.lineTotal,
          cost: (unit ?? 0) * i.quantity,
        };
      });
      const cost = items.reduce((n, i) => n + i.cost, 0);
      return {
        status,
        total: o.total,
        subtotal: o.subtotal,
        discount: o.discount,
        advance: o.advance,
        shippingFee: o.shippingFee,
        courierFee: o.courierFee,
        booked: o.consignmentId !== null || o.courierService !== null,
        city: o.city,
        zone: o.shippingZone,
        phone: o.phone,
        ip: o.ipAddress,
        recovered: o.recoveredFromId !== null,
        source: o.source,
        courierService: o.courierService,
        assignedToId: o.assignedToId,
        createdAt: o.createdAt,
        items,
        pl: orderProfit({ ...o, status, cost }),
        missing,
      };
    });
    return { orders, facts, missingCost };
  }

  /**
   * The daily profit statement: realised order profit, minus ads and other expenses recorded in
   * Accounts that day, plus other income.
   */
  private async profitDays(orders: Costed[], first: Date, last: Date): Promise<ProfitDay[]> {
    const money = await this.accounts.dailyMoney(bucketKey(first, 'day'), bucketKey(last, 'day'));
    const out = new Map<string, ProfitDay>();
    for (let at = startOfDay(first); at <= last; at = addDays(at, 1)) {
      const day = bucketKey(at, 'day');
      out.set(day, {
        day,
        delivered: 0,
        returned: 0,
        revenue: 0,
        productCost: 0,
        courier: 0,
        returnLoss: 0,
        ads: 0,
        expenses: 0,
        profit: 0,
      });
    }
    for (const o of orders) {
      const row = out.get(bucketKey(o.createdAt, 'day'));
      if (!row || !o.pl) continue;
      if (o.status === 'returned') row.returned++;
      else row.delivered++;
      row.revenue += o.pl.revenue;
      row.productCost += o.pl.productCost;
      row.courier += o.pl.courier;
      row.returnLoss += o.pl.returnLoss;
      row.profit += o.pl.profit;
    }
    for (const [day, m] of money) {
      const row = out.get(day);
      if (!row) continue;
      row.ads = m.ads;
      // other income lowers the expenses column (it is shown as one "Expenses" figure)
      row.expenses = m.expenses - m.otherIncome;
      row.profit -= row.ads + row.expenses;
    }
    return [...out.values()];
  }

  /** The dashboard date range: first and last Dhaka day (start-of-day instants). */
  private dashRange(q: { preset?: DashboardPreset; from?: string; to?: string }, now: Date) {
    const today = startOfDay(now);
    const preset = q.preset ?? '7d';
    if (preset === 'custom') {
      const a = q.from ? dhakaDay(q.from) : null;
      const b = q.to ? dhakaDay(q.to) : null;
      if (!a || !b) throw new BadRequestException('Pick a start and end date.');
      let [first, last] = a <= b ? [a, b] : [b, a];
      if (first > today) throw new BadRequestException('That range is in the future.');
      if (last > today) last = today;
      if (dayCount(first, last) > REPORT_MAX_RANGE_DAYS)
        throw new BadRequestException(`Pick at most ${REPORT_MAX_RANGE_DAYS} days.`);
      return { preset, first, last };
    }
    const ranges: Record<Exclude<DashboardPreset, 'custom'>, [Date, Date]> = {
      today: [today, today],
      yesterday: [addDays(today, -1), addDays(today, -1)],
      '7d': [addDays(today, -6), today],
      '30d': [addDays(today, -29), today],
      thismonth: [startOfMonth(now), today],
      lastmonth: [addMonths(now, -1), addDays(startOfMonth(now), -1)],
      '6m': [addMonths(now, -5), today],
    };
    const [first, last] = ranges[preset];
    return { preset, first, last };
  }

  /** Staff credits (from order activity) between two instants, best first. */
  private async racers(
    from: Date,
    to: Date,
    staff: { id: string; name: string; avatar: string | null }[],
  ): Promise<DashboardRacer[]> {
    const events = await this.prisma.orderEvent.findMany({
      where: { createdAt: { gte: from, lt: to }, actorId: { not: null } },
      select: { actorId: true, orderId: true, kind: true, text: true },
    });
    const credit = new Map<
      string,
      Record<'ready' | 'confirmed' | 'cancelled' | 'fake', Set<string>>
    >();
    for (const e of events) {
      const c = classifyActivity(e.kind, e.text).credit;
      if (!c || c === 'blocked') continue;
      const mine = credit.get(e.actorId!) ?? {
        ready: new Set<string>(),
        confirmed: new Set<string>(),
        cancelled: new Set<string>(),
        fake: new Set<string>(),
      };
      mine[c].add(e.orderId);
      credit.set(e.actorId!, mine);
    }
    return staff
      .map((s) => {
        const c = credit.get(s.id);
        const n = (k: 'ready' | 'confirmed' | 'cancelled' | 'fake') => c?.[k].size ?? 0;
        const decided = n('confirmed') + n('cancelled') + n('fake');
        return {
          id: s.id,
          name: s.name,
          avatar: s.avatar,
          ready: n('ready'),
          confirmed: n('confirmed'),
          cancelled: n('cancelled'),
          fake: n('fake'),
          cancelRate: decided ? Math.round((n('cancelled') / decided) * 100) : 0,
          prevRank: null as number | null,
        };
      })
      .sort(
        (a, b) => b.ready - a.ready || a.cancelRate - b.cancelRate || b.confirmed - a.confirmed,
      );
  }

  /**
   * Dashboard "Recovered x/y": checkouts recovered by staff ("Make order") during the period, out
   * of those plus every checkout still waiting (not contacted / called, any date, as the
   * Incomplete orders page's "All"), like the open order stages beside it. A recovery counts on
   * the day it was made; older rows without that time count on the day they started.
   */
  private async incompleteFlow(first: Date, end: Date) {
    const inRange = { gte: first, lt: end };
    const [waiting, recovered] = await Promise.all([
      this.prisma.incompleteCheckout.count({ where: { state: { not: 'recovered' } } }),
      this.prisma.incompleteCheckout.count({
        where: {
          state: 'recovered',
          OR: [{ handledAt: inRange }, { handledAt: null, createdAt: inRange }],
        },
      }),
    ]);
    return { total: waiting + recovered, recovered };
  }

  async dashboard(
    q: { preset?: DashboardPreset; from?: string; to?: string } = {},
    now = new Date(),
  ): Promise<DashboardOverview> {
    const { preset, first, last } = this.dashRange(q, now);
    const today = startOfDay(now);
    const days = dayCount(first, last);
    const end = addDays(last, 1);
    const prevFirst = addDays(first, -days);
    const yesterday = addDays(today, -1);
    const scanFrom = prevFirst < yesterday ? prevFirst : yesterday;
    const monthStart = startOfMonth(now);
    const lastMonthStart = addMonths(now, -1);

    const [{ orders }, staff, blocked, openGroups, incomplete, lowStock, lifetime, partials] =
      await Promise.all([
        this.orders(scanFrom, end < addDays(today, 1) ? addDays(today, 1) : end),
        this.panel.staff(),
        this.prisma.blockedContact.findMany({ select: { kind: true, value: true } }),
        this.prisma.order.groupBy({
          by: ['status'],
          where: {
            status: { in: ['PENDING', 'NO_ANSWER', 'CONFIRMED', 'FOLLOW_UP', 'READY', 'SHIPPED'] },
          },
          _count: { _all: true },
          _sum: { total: true },
        }),
        this.incompleteFlow(first, end),
        this.stats.lowStock(8),
        this.prisma.order.aggregate({ where: { status: 'DELIVERED' }, _sum: { total: true } }),
        this.prisma.order.findMany({
          where: { status: 'PARTIAL' },
          select: { total: true, advance: true, codAmount: true },
        }),
      ]);

    const inRange = (o: Costed, a: Date, b: Date) => o.createdAt >= a && o.createdAt < b;
    const cur = orders.filter((o) => inRange(o, first, end));
    const prev = orders.filter((o) => inRange(o, prevFirst, first));
    const [curDays, prevDays] = await Promise.all([
      this.profitDays(cur, first, last),
      this.profitDays(prev, prevFirst, addDays(first, -1)),
    ]);

    const sum = <T>(xs: T[], f: (x: T) => number) => xs.reduce((n, x) => n + f(x), 0);
    const stats = (os: Costed[], ds: ProfitDay[]) => {
      const sales = sum(ds, (d) => d.revenue);
      const profit = sum(ds, (d) => d.profit);
      const delivered = sum(ds, (d) => d.delivered);
      const returned = sum(ds, (d) => d.returned);
      const decided = os.filter((o) => !['pending', 'no_answer', 'follow_up'].includes(o.status));
      const kept = decided.filter((o) => o.status !== 'cancelled' && o.status !== 'fake');
      return {
        orders: os.length,
        sales,
        profit,
        aov: delivered ? Math.round(sales / delivered) : null,
        confirmRate: pct(kept.length, decided.length),
        success: pct(delivered, delivered + returned),
        margin: sales ? Math.round((profit / sales) * 100) : null,
      };
    };
    const a = stats(cur, curDays);
    const b = stats(prev, prevDays);
    const delta = (k: keyof typeof a) => ({ now: a[k], prev: b[k] });

    const value = (os: Costed[]) =>
      sum(
        os.filter((o) => o.status !== 'cancelled' && o.status !== 'fake'),
        (o) => o.total,
      );
    const todays = orders.filter((o) => inRange(o, today, addDays(today, 1)));
    const yOrders = orders.filter((o) => inRange(o, yesterday, today));
    const yDay = (await this.profitDays(yOrders, yesterday, yesterday))[0];

    const isBlocked = (o: Costed) =>
      blocked.some(
        (x) => (x.kind === 'phone' && x.value === o.phone) || (x.kind === 'ip' && x.value === o.ip),
      );
    const open = (statuses: OrderStatus[]) => {
      const gs = openGroups.filter((g) => statuses.includes(g.status));
      return {
        count: sum(gs, (g) => g._count._all),
        value: sum(gs, (g) => g._sum.total ?? 0),
      };
    };
    const stopped = (os: Costed[]) => ({ count: os.length, value: sum(os, (o) => o.total) });

    const hours = Array.from({ length: 24 }, () => 0);
    for (const o of cur) hours[(o.createdAt.getUTCHours() + 6) % 24]!++;

    const districts = new Map<string, number>();
    for (const o of cur) districts.set(o.city, (districts.get(o.city) ?? 0) + 1);
    const sources = new Map<string, number>();
    for (const o of cur) {
      const s = o.recovered ? 'Recovered' : o.source;
      sources.set(s, (sources.get(s) ?? 0) + 1);
    }

    const sold = new Map<string, { name: string; quantity: number; value: number }>();
    for (const o of cur) {
      if (!isSale(o.status)) continue;
      for (const i of o.items) {
        if (!i.productId) continue;
        const s = sold.get(i.productId) ?? { name: i.name, quantity: 0, value: 0 };
        s.quantity += i.quantity;
        s.value += i.lineTotal;
        sold.set(i.productId, s);
      }
    }
    const top = [...sold.entries()].sort((x, y) => y[1].value - x[1].value).slice(0, 10);

    const [images, race, racePrev, lastMonth] = await Promise.all([
      this.catalog.mainImages(top.map(([id]) => id)),
      this.racers(monthStart, addDays(today, 1), staff),
      this.racers(monthStart, today, staff),
      this.racers(lastMonthStart, monthStart, staff),
    ]);
    const prevRanks = new Map(
      racePrev.filter((r) => r.ready || r.confirmed).map((r, i) => [r.id, i + 1]),
    );
    for (const r of race) r.prevRank = prevRanks.get(r.id) ?? null;
    let performer = { label: bucketLabelMonth(lastMonthStart), rows: lastMonth };
    if (!lastMonth.some((r) => r.ready || r.confirmed)) {
      performer = {
        label: 'Last 30 days',
        rows: await this.racers(addDays(today, -29), addDays(today, 1), staff),
      };
    }
    const active = (rs: DashboardRacer[]) =>
      rs.filter((r) => r.ready || r.confirmed || r.cancelled || r.fake);
    return {
      range: {
        preset,
        from: bucketKey(first, 'day'),
        to: bucketKey(last, 'day'),
        today: bucketKey(today, 'day'),
        days,
      },
      today: { orders: todays.length, value: value(todays) },
      kpis: {
        orders: delta('orders'),
        sales: delta('sales'),
        profit: delta('profit'),
        aov: delta('aov'),
        confirmRate: delta('confirmRate'),
        success: delta('success'),
        margin: delta('margin'),
      },
      lifetimeSales:
        (lifetime._sum.total ?? 0) +
        sum(partials, (p) => (p.codAmount ?? Math.max(0, p.total - p.advance)) + p.advance),
      days: curDays.map((d) => ({
        day: d.day,
        orders: cur.filter((o) => bucketKey(o.createdAt, 'day') === d.day).length,
        delivered: d.delivered,
        sales: d.revenue,
        profit: d.profit,
      })),
      yesterday: {
        day: bucketKey(yesterday, 'day'),
        orders: yOrders.length,
        sales: yDay?.revenue ?? 0,
      },
      flow: {
        open: [
          { key: 'pending', ...open(['PENDING', 'NO_ANSWER']) },
          { key: 'confirmed', ...open(['CONFIRMED']) },
          { key: 'follow_up', ...open(['FOLLOW_UP']) },
          { key: 'ready', ...open(['READY']) },
          { key: 'shipped', ...open(['SHIPPED']) },
        ],
        stopped: [
          { key: 'cancelled', ...stopped(cur.filter((o) => o.status === 'cancelled')) },
          { key: 'blocked', ...stopped(cur.filter(isBlocked)) },
          { key: 'fake', ...stopped(cur.filter((o) => o.status === 'fake')) },
        ],
        incomplete,
      },
      hours,
      lowStock: lowStock.map((p) => ({ id: p.id, name: p.name, image: p.image, stock: p.stock })),
      lowStockLevel: LOW_STOCK_THRESHOLD,
      race: {
        daysLeft: dayCount(today, addDays(addMonths(now, 1), -1)) - 1,
        rows: active(race),
      },
      topPerformer: { label: performer.label, rows: active(performer.rows).slice(0, 3) },
      topProducts: top.map(([productId, s]) => ({
        productId,
        name: s.name,
        image: images.get(productId) ?? null,
        quantity: s.quantity,
        value: s.value,
      })),
      zones: {
        inside: cur.filter((o) => o.zone === 'inside_dhaka').length,
        outside: cur.filter((o) => o.zone !== 'inside_dhaka').length,
        districts: [...districts.entries()]
          .sort((x, y) => y[1] - x[1])
          .slice(0, 5)
          .map(([name, count]) => ({ name, count })),
      },
      sources: [...sources.entries()]
        .sort((x, y) => y[1] - x[1])
        .map(([source, count]) => ({ source, count })),
      missingCost: sum(cur, (o) => o.missing),
    };
  }

  /**
   * Accounts → Profit & loss for a period: realised order profit (delivered / returned orders
   * placed in the period), the profit-and-loss expenses and other income recorded in Accounts,
   * and what was recorded but isn't profit (stock purchases, withdrawals, payouts, investment).
   */
  async profitAndLoss(period: PlPeriod, now = new Date()): Promise<ProfitAndLoss> {
    const today = startOfDay(now);
    let fromDate: Date;
    let toDate: Date = today;
    if (period === 'this_month') fromDate = startOfMonth(now);
    else if (period === 'last_month') {
      fromDate = addMonths(now, -1);
      toDate = addDays(startOfMonth(now), -1);
    } else fromDate = addDays(today, -(Number(period) - 1));
    const from = bucketKey(fromDate, 'day');
    const to = bucketKey(toDate, 'day');

    const [{ orders }, totals] = await Promise.all([
      this.orders(fromDate),
      this.accounts.categoryTotals(from, to),
    ]);
    const o = {
      delivered: 0,
      returned: 0,
      revenue: 0,
      productCost: 0,
      courier: 0,
      returnLoss: 0,
      grossProfit: 0,
    };
    let missingCost = 0;
    for (const order of orders) {
      if (bucketKey(order.createdAt, 'day') > to) continue;
      missingCost += order.missing;
      if (!order.pl) continue;
      if (order.status === 'returned') o.returned++;
      else o.delivered++;
      o.revenue += order.pl.revenue;
      o.productCost += order.pl.productCost;
      o.courier += order.pl.courier;
      o.returnLoss += order.pl.returnLoss;
      o.grossProfit += order.pl.profit;
    }

    // every P&L expense category with money in the period (the shop's own categories count too)
    const plExpenses = new Map<string, number>();
    for (const t of totals) {
      const c = t.category;
      if (t.type === 'expense' && c && isPlCategory('expense', c))
        plExpenses.set(c, (plExpenses.get(c) ?? 0) + t.amount);
    }
    const expenses = [...plExpenses]
      .map(([category, amount]) => ({
        category,
        label: categoryLabel('expense', category),
        amount,
      }))
      .filter((e) => e.amount > 0)
      .sort((a, b) => b.amount - a.amount);
    const totalExpenses = expenses.reduce((n, e) => n + e.amount, 0);
    const otherIncome = totals
      .filter((t) => t.type === 'income' && isPlCategory('income', t.category))
      .reduce((n, t) => n + t.amount, 0);
    const notInProfit = totals
      .filter((t) => !isPlCategory(t.type, t.category))
      .map((t) => ({
        label: `${categoryLabel(t.type, t.category)} (${t.type === 'expense' ? 'out' : 'in'})`,
        amount: t.amount,
      }))
      .filter((t) => t.amount > 0);

    return {
      period,
      from,
      to,
      orders: o,
      expenses,
      totalExpenses,
      otherIncome,
      netProfit: o.grossProfit - totalExpenses + otherIncome,
      notInProfit,
      missingCost,
    };
  }

  /**
   * Accounts → Profit & cash flow (demo pageProfit): the daily profit rows, where the money is
   * now (accounts, couriers, stock at cost), money in and out recorded in the period, and the
   * margin of every product with the units sold in orders placed in the period.
   */
  async cashFlow(days: CashFlowDays, now = new Date()): Promise<CashFlowPage> {
    const fromDate = addDays(startOfDay(now), -(days - 1));
    const [{ orders, missingCost }, accounts, ship, econ, totals] = await Promise.all([
      this.orders(fromDate),
      this.accounts.accounts(),
      this.ops.shipments(),
      this.catalog.productEconomics(),
      this.accounts.categoryTotals(bucketKey(fromDate, 'day'), bucketKey(now, 'day')),
    ]);
    const rows = await this.profitDays(orders, fromDate, now);
    const units = new Map<string, number>();
    for (const o of orders) {
      if (!isSale(o.status)) continue;
      for (const i of o.items)
        if (i.productId) units.set(i.productId, (units.get(i.productId) ?? 0) + i.quantity);
    }
    const money = (type: 'income' | 'expense') =>
      totals
        .filter((t) => t.type === type && t.amount > 0)
        .map((t) => ({ label: categoryLabel(type, t.category), amount: t.amount }))
        .sort((a, b) => b.amount - a.amount);
    return {
      days,
      rows,
      accounts: accounts.filter((a) => a.isActive),
      inTransit: ship.couriers.reduce((n, c) => n + c.inTransitCod, 0),
      payoutPending: ship.payouts.reduce((n, p) => n + p.net, 0),
      stockValue: econ.stockValue,
      cashIn: money('income'),
      cashOut: money('expense'),
      products: econ.products.map((p) => ({ ...p, units: units.get(p.id) ?? 0 })),
      missingCost,
    };
  }

  /** Sales report (client's final demo): the profit sheet for a range of order dates. */
  async salesReport(
    q: { preset?: ReportPreset; from?: string; to?: string } = {},
    now = new Date(),
  ): Promise<SalesReport> {
    const { preset, first, last } = this.dashRange({ ...q, preset: q.preset ?? '30d' }, now);
    const end = addDays(last, 1);
    const [{ orders }, staff, money] = await Promise.all([
      this.orders(first, end),
      this.panel.staff(),
      this.accounts.dailyMoney(bucketKey(first, 'day'), bucketKey(last, 'day')),
    ]);
    const sum = <T>(xs: T[], f: (x: T) => number) => xs.reduce((n, x) => n + f(x), 0);
    const bucket = (os: Costed[]) => ({ count: os.length, value: sum(os, (o) => o.subtotal) });
    const cost = (o: Costed) => sum(o.items, (i) => i.cost);
    const has =
      (...s: OrderStatusName[]) =>
      (o: Costed) =>
        s.includes(o.status);

    const cancelled = orders.filter(has('cancelled'));
    const fake = orders.filter(has('fake'));
    const notConfirmed = orders.filter(has('pending', 'no_answer', 'follow_up'));
    const confirmed = orders.filter(
      (o) => !['pending', 'no_answer', 'follow_up', 'cancelled', 'fake'].includes(o.status),
    );
    const returned = confirmed.filter(has('returned'));
    const sold = confirmed.filter((o) => o.status !== 'returned');
    const onTheWay = sold.filter(has('confirmed', 'ready', 'shipped'));
    const done = sold.filter(has('delivered', 'partial'));
    const profitOf = (os: Costed[]) => sum(os, (o) => o.subtotal - o.discount - cost(o));
    const discount = sum(sold, (o) => o.discount);
    const sales = sum(sold, (o) => o.subtotal) - discount;
    const buyingCost = sum(sold, cost);

    // delivery charge: what customers paid for delivery vs what the couriers charged
    const zone = (inside: boolean) => {
      const xs = orders.filter((o) => o.booked && (o.zone === 'inside_dhaka') === inside);
      const ret = xs.filter((o) => o.status === 'returned');
      return {
        parcels: xs.length,
        returned: ret.length,
        collected: sum(
          xs.filter((o) => o.status !== 'returned' && o.status !== 'cancelled'),
          (o) => o.shippingFee,
        ),
        paid: sum(xs, (o) => {
          const fee = o.courierFee ?? o.shippingFee;
          return o.status === 'returned'
            ? fee + Math.round(fee / 2)
            : fee + Math.round(Math.max(0, o.total - o.advance) * COD_FEE);
        }),
      };
    };

    const phones = [...new Set(orders.map((o) => o.phone))];
    const repeatPhones = phones.length
      ? new Set(
          (
            await this.prisma.order.groupBy({
              by: ['phone'],
              where: { phone: { in: phones } },
              _count: { _all: true },
            })
          )
            .filter((g) => g._count._all > 1)
            .map((g) => g.phone),
        )
      : new Set<string>();

    const sources = new Map<string, { count: number; value: number }>();
    for (const o of orders) {
      const k = o.recovered ? 'Recovered' : o.source;
      const s = sources.get(k) ?? { count: 0, value: 0 };
      s.count++;
      if (o.status !== 'cancelled' && o.status !== 'fake') s.value += o.total;
      sources.set(k, s);
    }

    const prods = new Map<
      string,
      {
        name: string;
        orders: number;
        units: number;
        revenue: number;
        buyingCost: number;
        returns: number;
      }
    >();
    for (const o of [...sold, ...returned]) {
      const seen = new Set<string>();
      for (const i of o.items) {
        if (!i.productId) continue;
        const p = prods.get(i.productId) ?? {
          name: i.name,
          orders: 0,
          units: 0,
          revenue: 0,
          buyingCost: 0,
          returns: 0,
        };
        if (!seen.has(i.productId)) {
          seen.add(i.productId);
          if (o.status === 'returned') p.returns++;
          else p.orders++;
        }
        if (o.status !== 'returned') {
          p.units += i.quantity;
          p.revenue += i.lineTotal;
          p.buyingCost += i.cost;
        }
        prods.set(i.productId, p);
      }
    }
    const productRows = [...prods.entries()]
      .filter(([, p]) => p.orders)
      .sort((x, y) => y[1].orders - x[1].orders || y[1].revenue - x[1].revenue);

    const [images, team] = await Promise.all([
      this.catalog.mainImages(productRows.map(([id]) => id)),
      this.racers(first, end, staff),
    ]);

    const days: SalesReport['days'] = [];
    for (let at = last; at >= first; at = addDays(at, -1)) {
      const key = bucketKey(at, 'day');
      const xs = orders.filter((o) => bucketKey(o.createdAt, 'day') === key);
      if (!xs.length) continue;
      const s = xs.filter(
        (o) =>
          !['pending', 'no_answer', 'follow_up', 'cancelled', 'fake', 'returned'].includes(
            o.status,
          ),
      );
      days.push({
        day: key,
        orders: xs.length,
        value: sum(xs, (o) => o.subtotal),
        confirmed: xs.filter(
          (o) => !['pending', 'no_answer', 'follow_up', 'cancelled', 'fake'].includes(o.status),
        ).length,
        cancelled: xs.filter(has('cancelled', 'fake')).length,
        sales: sum(s, (o) => o.subtotal - o.discount),
        profit: profitOf(s),
      });
    }

    return {
      range: {
        preset: preset as ReportPreset,
        from: bucketKey(first, 'day'),
        to: bucketKey(last, 'day'),
        today: bucketKey(startOfDay(now), 'day'),
        days: dayCount(first, last),
      },
      received: bucket(orders),
      cancelled: bucket(cancelled),
      fake: bucket(fake),
      notConfirmed: bucket(notConfirmed),
      confirmed: bucket(confirmed),
      returned: bucket(returned),
      sold: bucket(sold),
      onTheWay: bucket(onTheWay),
      discount,
      discountOrders: sold.filter((o) => o.discount > 0).length,
      sales,
      buyingCost,
      profit: sales - buyingCost,
      sureProfit: profitOf(done),
      expectedProfit: profitOf(onTheWay),
      delivery: { inside: zone(true), outside: zone(false) },
      accounts: {
        ads: sum([...money.values()], (m) => m.ads),
        otherCosts: sum([...money.values()], (m) => m.expenses - m.otherIncome),
      },
      units: sum(sold, (o) => sum(o.items, (i) => i.quantity)),
      repeatOrders: orders.filter((o) => repeatPhones.has(o.phone)).length,
      sources: [...sources.entries()]
        .sort((x, y) => y[1].count - x[1].count)
        .map(([source, v]) => ({ source, ...v })),
      products: productRows.map(([productId, p]) => ({
        productId,
        name: p.name,
        image: images.get(productId) ?? null,
        orders: p.orders,
        units: p.units,
        revenue: p.revenue,
        buyingCost: p.buyingCost,
        returns: p.returns,
      })),
      days,
      team: team
        .filter((t) => t.ready || t.confirmed || t.cancelled || t.fake)
        .map((t) => ({
          id: t.id,
          name: t.name,
          avatar: t.avatar,
          confirmed: t.confirmed,
          ready: t.ready,
          cancelled: t.cancelled,
          fake: t.fake,
        })),
      missingCost: sum(sold, (o) => o.missing),
    };
  }
}
