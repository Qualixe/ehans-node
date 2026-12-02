import { BadRequestException, Injectable } from '@nestjs/common';
import {
  type CashFlowDays,
  type CashFlowPage,
  categoryLabel,
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
  INCOME_CATEGORIES,
  type IncomeCategory,
  type PlPeriod,
  type ProfitAndLoss,
  type DashboardAlert,
  type DashboardOverview,
  NOT_SALE_STATUSES,
  ORDER_STATUS_LABELS,
  ORDER_STATUSES,
  type OrderStatusName,
  type ProfitDay,
  type ReportColumn,
  type ReportPage,
  type ReportPeriod,
  type ReportTab,
  REPORT_MAX_RANGE_DAYS,
} from '@ehans/shared';
import type { OrderStatus } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CatalogCheckoutService, type ProductFacts } from '../catalog/catalog-checkout.service.js';
import { CatalogStatsService } from '../catalog/catalog-stats.service.js';
import { AccountsService } from '../accounts/accounts.service.js';
import { FraudService } from '../fraud/fraud.service.js';
import {
  addDays,
  addMonths,
  bucketKey,
  bucketLabel,
  dhakaDay,
  startOfDay,
  startOfMonth,
} from './dhaka-time.js';
import { OpsService } from './ops.service.js';
import { OrderPanelService } from './order-panel.service.js';

const COD_FEE = 0.01;
const fromDb = (s: OrderStatus) => s.toLowerCase() as OrderStatusName;
const isSale = (s: OrderStatusName) => !NOT_SALE_STATUSES.includes(s);
/** past confirmation: what "Confirmed+" counts in the team table */
const NOT_CONFIRMED: OrderStatusName[] = [
  'pending',
  'no_answer',
  'follow_up',
  'cancelled',
  'returned',
  'fake',
];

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

const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : null);

const orderSelect = {
  status: true,
  total: true,
  advance: true,
  codAmount: true,
  courierFee: true,
  shippingFee: true,
  city: true,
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
  city: string;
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

const COURIER_NAMES: Record<string, string> = {
  steadfast: 'Steadfast',
  pathao: 'Pathao',
  redx: 'RedX',
  paperfly: 'Paperfly',
};

/** Dashboard and Reports (demo pageDashboard / pageReports) from real orders only. */
@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogCheckoutService,
    private readonly stats: CatalogStatsService,
    private readonly fraud: FraudService,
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
        city: o.city,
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

  async dashboard(now = new Date()): Promise<DashboardOverview> {
    const from30 = addDays(startOfDay(now), -29);
    const [{ orders, missingCost }, panel, ship, lowStock, staff, pending] = await Promise.all([
      this.orders(from30),
      this.panel.overview(),
      this.ops.shipments(),
      this.stats.lowStock(5),
      this.panel.staff(),
      this.prisma.order.findMany({ where: { status: 'PENDING' }, select: { phone: true } }),
    ]);
    const saved = await this.fraud.saved(pending.map((p) => p.phone));
    const f7 = await this.profitDays(orders, addDays(startOfDay(now), -6), now);
    const payout = ship.payouts.reduce((n, p) => n + p.net, 0);

    const days = f7.map(({ day }) => {
      const mine = orders.filter((o) => bucketKey(o.createdAt, 'day') === day);
      return {
        day,
        orders: mine.length,
        delivered: mine.filter((o) => o.status === 'delivered').length,
      };
    });

    const counts = new Map<OrderStatusName, number>();
    for (const o of orders) counts.set(o.status, (counts.get(o.status) ?? 0) + 1);

    const names = new Map(staff.map((s) => [s.id, s.name]));
    const teams = new Map<string, DashboardOverview['team'][number]>();
    for (const o of orders) {
      const key = o.assignedToId ?? '';
      const t = teams.get(key) ?? {
        id: o.assignedToId,
        name: o.assignedToId ? (names.get(o.assignedToId) ?? 'Former staff') : 'Unassigned',
        handled: 0,
        confirmed: 0,
        cancelled: 0,
      };
      t.handled++;
      if (!NOT_CONFIRMED.includes(o.status)) t.confirmed++;
      if (o.status === 'cancelled') t.cancelled++;
      teams.set(key, t);
    }

    const sold = new Map<string, { name: string; quantity: number }>();
    for (const o of orders) {
      if (!isSale(o.status)) continue;
      for (const i of o.items) {
        if (!i.productId) continue;
        const s = sold.get(i.productId) ?? { name: i.name, quantity: 0 };
        s.quantity += i.quantity;
        sold.set(i.productId, s);
      }
    }
    const top = [...sold.entries()].sort((a, b) => b[1].quantity - a[1].quantity).slice(0, 5);
    const images = await this.catalog.mainImages(top.map(([id]) => id));

    const attention: DashboardAlert[] = [
      ...panel.attention.map((a) => ({
        kind: a.kind,
        number: a.number,
        text:
          a.kind === 'dup'
            ? `#${a.number} ${a.customerName} looks like a duplicate`
            : `#${a.number} came from a blocked ${a.by}`,
      })),
      ...lowStock.map((p) => ({
        kind: 'stock' as const,
        text: `${p.name}: ${p.stock <= 0 ? 'out of stock' : `only ${p.stock} left`}`,
      })),
    ];

    return {
      kpis: panel.kpis,
      finance: {
        profit7: f7.reduce((n, d) => n + d.profit, 0),
        revenue7: f7.reduce((n, d) => n + d.revenue, 0),
        ads7: f7.reduce((n, d) => n + d.ads, 0),
        withCouriers: ship.couriers.reduce((n, c) => n + c.inTransitCod, 0) + payout,
        readyForPayout: payout,
        unchecked: pending.filter((p) => !saved[p.phone]).length,
      },
      days,
      attention,
      statuses: ORDER_STATUSES.filter((s) => counts.get(s)).map((s) => ({
        status: s,
        count: counts.get(s)!,
      })),
      team: [...teams.values()].sort((a, b) => b.handled - a.handled),
      bestSellers: top.map(([productId, s]) => ({
        productId,
        name: s.name,
        image: images.get(productId) ?? null,
        quantity: s.quantity,
      })),
      missingCost,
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

    const expenses = (Object.keys(EXPENSE_CATEGORIES) as ExpenseCategory[])
      .filter((k) => EXPENSE_CATEGORIES[k].pl)
      .map((category) => ({
        category,
        label: EXPENSE_CATEGORIES[category].label,
        amount: totals
          .filter((t) => t.type === 'expense' && t.category === category)
          .reduce((n, t) => n + t.amount, 0),
      }))
      .filter((e) => e.amount > 0)
      .sort((a, b) => b.amount - a.amount);
    const totalExpenses = expenses.reduce((n, e) => n + e.amount, 0);
    const otherIncome = totals
      .filter((t) => t.type === 'income' && t.category === 'other')
      .reduce((n, t) => n + t.amount, 0);
    const notInProfit = totals
      .filter((t) =>
        t.type === 'expense'
          ? !EXPENSE_CATEGORIES[t.category as ExpenseCategory]?.pl
          : !INCOME_CATEGORIES[t.category as IncomeCategory]?.pl,
      )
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

  async report(
    tab: ReportTab,
    range: { days: ReportPeriod } | { from: string; to: string },
    now = new Date(),
  ): Promise<ReportPage> {
    const today = startOfDay(now);
    let first: Date;
    let last: Date;
    let days: ReportPeriod | null = null;
    if ('days' in range) {
      days = range.days;
      first = addDays(today, -(days - 1));
      last = today;
    } else {
      const a = dhakaDay(range.from);
      const b = dhakaDay(range.to);
      if (!a || !b) throw new BadRequestException('Pick a real date.');
      [first, last] = a <= b ? [a, b] : [b, a];
      if (first > today) throw new BadRequestException('That range is in the future.');
      if (last > today) last = today;
      if ((last.getTime() - first.getTime()) / 86_400_000 + 1 > REPORT_MAX_RANGE_DAYS)
        throw new BadRequestException(`Pick at most ${REPORT_MAX_RANGE_DAYS} days.`);
    }
    const { orders, facts, missingCost } = await this.orders(first, addDays(last, 1));
    const daily = await this.profitDays(orders, first, last);
    const sum = (k: 'revenue' | 'delivered' | 'profit' | 'returned') =>
      daily.reduce((n, d) => n + d[k], 0);
    const base = {
      tab,
      days,
      from: bucketKey(first, 'day'),
      to: bucketKey(last, 'day'),
      today: bucketKey(today, 'day'),
      summary: {
        sales: sum('revenue'),
        delivered: sum('delivered'),
        profit: sum('profit'),
        returned: sum('returned'),
      },
      missingCost,
      note: null as string | null,
    };
    const col = (label: string, kind: ReportColumn['kind'] = 'int'): ReportColumn => ({
      label,
      kind,
    });

    if (tab === 'daily') {
      const todayKey = bucketKey(now, 'day');
      return {
        ...base,
        head: [
          col('Date', 'text'),
          col('Delivered'),
          col('Returned'),
          col('Sales', 'money'),
          col('Product cost', 'money'),
          col('Courier', 'money'),
          col('Return loss', 'money'),
          col('Ads', 'money'),
          col('Expenses', 'money'),
          col('Net profit', 'money'),
        ],
        rows: [...daily]
          .reverse()
          .map((d) => [
            d.day === todayKey ? 'Today' : bucketLabel(new Date(`${d.day}T06:00:00Z`), 'day'),
            d.delivered,
            d.returned,
            d.revenue,
            d.productCost,
            d.courier,
            d.returnLoss,
            d.ads,
            d.expenses,
            d.profit,
          ]),
        note: 'Orders are grouped by the day they were placed; ads and expenses by the date recorded in Accounts (other income lowers Expenses).',
      };
    }

    if (tab === 'products') {
      const by = new Map<string, { name: string; units: number; value: number; gross: number }>();
      for (const o of orders) {
        if (!isSale(o.status)) continue;
        for (const i of o.items) {
          const key = i.productId ?? `name:${i.name}`;
          const g = by.get(key) ?? { name: i.name, units: 0, value: 0, gross: 0 };
          g.units += i.quantity;
          g.value += i.lineTotal;
          g.gross += i.lineTotal - i.cost;
          by.set(key, g);
        }
      }
      return {
        ...base,
        head: [
          col('Product', 'text'),
          col('Category', 'text'),
          col('Units'),
          col('Sales value', 'money'),
          col('Gross profit', 'money'),
          col('Stock left'),
        ],
        rows: [...by.entries()]
          .sort((a, b) => b[1].units - a[1].units)
          .map(([key, g]) => {
            const f = facts.get(key);
            return [g.name, f?.category ?? '—', g.units, g.value, g.gross, f ? f.stock : null];
          }),
        note: 'Open orders count too (cancelled, returned and fake do not). Gross profit = sales − product cost.',
      };
    }

    if (tab === 'status') {
      return {
        ...base,
        head: [col('Status', 'text'), col('Orders'), col('Value', 'money'), col('Share', 'pct')],
        rows: ORDER_STATUSES.map((s) => {
          const mine = orders.filter((o) => o.status === s);
          return [
            ORDER_STATUS_LABELS[s],
            mine.length,
            mine.reduce((n, o) => n + o.total, 0),
            pct(mine.length, orders.length),
          ];
        }),
      };
    }

    const staff =
      tab === 'team' ? new Map((await this.panel.staff()).map((s) => [s.id, s.name])) : null;
    const keyOf = (o: Costed): [string, string] | null => {
      if (tab === 'district') return [o.city, o.city];
      if (tab === 'source') return [o.source, o.source];
      if (tab === 'courier')
        return o.courierService
          ? [o.courierService, COURIER_NAMES[o.courierService] ?? o.courierService]
          : null;
      return o.assignedToId
        ? [o.assignedToId, staff!.get(o.assignedToId) ?? 'Former staff']
        : ['', 'Unassigned'];
    };
    const groups = new Map<
      string,
      {
        label: string;
        orders: number;
        delivered: number;
        returned: number;
        cancelled: number;
        value: number;
        profit: number;
      }
    >();
    for (const o of orders) {
      const k = keyOf(o);
      if (!k) continue;
      const g = groups.get(k[0]) ?? {
        label: k[1],
        orders: 0,
        delivered: 0,
        returned: 0,
        cancelled: 0,
        value: 0,
        profit: 0,
      };
      g.orders++;
      if (o.status === 'delivered') g.delivered++;
      if (o.status === 'returned') g.returned++;
      if (o.status === 'cancelled') g.cancelled++;
      if (o.status !== 'cancelled') g.value += o.total;
      g.profit += o.pl?.profit ?? 0;
      groups.set(k[0], g);
    }
    return {
      ...base,
      head: [
        col('Name', 'text'),
        col('Orders'),
        col('Delivered'),
        col('Returned'),
        col('Cancelled'),
        col('Success', 'pct'),
        col('Order value', 'money'),
        col('Realised profit', 'money'),
      ],
      rows: [...groups.values()]
        .sort((a, b) => b.value - a.value)
        .map((g) => [
          g.label,
          g.orders,
          g.delivered,
          g.returned,
          g.cancelled,
          pct(g.delivered, g.delivered + g.returned),
          g.value,
          g.profit,
        ]),
      note: 'Success = delivered ÷ (delivered + returned). Order value leaves out cancelled orders.',
    };
  }
}
