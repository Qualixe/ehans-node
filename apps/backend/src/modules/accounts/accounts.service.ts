import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  type AccountStatement,
  type AccountTransaction,
  type AccountsMonth,
  type AccountsOverview,
  type AccountsPlan,
  type AccountsYear,
  CUSTOM_CATEGORY_MAX,
  DEFAULT_ACCOUNTS_PLAN,
  type CategoryAmount,
  type AdminUser,
  type DayMoney,
  EXPENSE_CATEGORIES,
  type ExpenseCategory,
  INCOME_CATEGORIES,
  type MoneyAccount,
  type MoneyAccountInput,
  type MoneyAccountKind,
  type TransactionFilters,
  type TransactionInput,
  type TransactionType,
  type TransactionsPage,
  type LoanRow,
  SYSTEM_EXPENSE_CATEGORIES,
  categoryLabel,
  customCategoryKey,
  isCustomCategory,
  isMonthLocked,
  isPlCategory,
} from '@ehans/shared';
import {
  MoneyAccountKind as DbKind,
  Prisma,
  TransactionType as DbType,
} from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';

const PAGE_SIZE = 25;
const toType = (t: DbType) => t.toLowerCase() as TransactionType;
const toKind = (k: DbKind) => k.toLowerCase() as MoneyAccountKind;

/** "2026-11-29" ↔ a DATE column (stored as midnight UTC of that calendar day). */
export const dayToDate = (day: string) => new Date(`${day}T00:00:00Z`);
export const dateToDay = (date: Date) => date.toISOString().slice(0, 10);
/** Today on the shop's clock (Asia/Dhaka, UTC+6, no daylight saving). */
export const dhakaToday = (now = new Date()) =>
  new Date(now.getTime() + 6 * 3600_000).toISOString().slice(0, 10);

const PLAN_KEY = 'accounts_plan';
const pad2 = (n: number) => String(n).padStart(2, '0');
/** Days in a "2026-11" month. */
const monthDays = (m: string) =>
  new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate();
const shiftMonth = (m: string, by: number) => {
  const d = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + by, 1));
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}`;
};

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

const monthLabel = (m: string) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;

const txInclude = {
  account: { select: { id: true, name: true } },
  toAccount: { select: { id: true, name: true } },
  supplierPurchase: { select: { id: true } },
  supplierPayment: { select: { id: true } },
  salaryPayment: { select: { id: true } },
  billPayment: { select: { id: true } },
} as const;
type TxRow = Prisma.AccountTransactionGetPayload<{ include: typeof txInclude }>;

/** Receipts and photos the Accounts screens upload (POST admin/accounts/photos). */
export const ACCOUNTS_UPLOAD_PREFIX = '/uploads/accounts/';
export const isAccountsUpload = (p: string | null | undefined) =>
  !p || (p.startsWith(ACCOUNTS_UPLOAD_PREFIX) && /^[\w/.-]+$/.test(p) && !p.includes('..'));

/**
 * Accounts & finance: money accounts with live balances, income / expense / transfer entries,
 * and the per-day totals the profit & loss and the reports use. Exported for the orders module.
 */
@Injectable()
export class AccountsService {
  private readonly logger = new Logger(AccountsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  // ---------------------------------------------------------------- money accounts

  /**
   * The Accounts demo starts with Hand cash, Bank, bKash and Nagad at ৳0: make them the first time
   * a shop with no money accounts opens Accounts (an advisory lock stops two requests both adding).
   */
  private async ensureDefaultAccounts(): Promise<void> {
    if (await this.prisma.moneyAccount.count()) return;
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(812734)`;
      if (await tx.moneyAccount.count()) return;
      const base = Date.now();
      await tx.moneyAccount.createMany({
        data: (
          [
            ['Hand cash', DbKind.CASH],
            ['Bank', DbKind.BANK],
            ['bKash', DbKind.MOBILE],
            ['Nagad', DbKind.MOBILE],
          ] as const
        ).map(([name, kind], i) => ({
          name,
          kind,
          openingBalance: 0,
          isActive: true,
          createdAt: new Date(base + i),
        })),
        skipDuplicates: true,
      });
      this.logger.log('default money accounts created');
    });
  }

  async accounts(): Promise<MoneyAccount[]> {
    await this.ensureDefaultAccounts();
    const [rows, outs, ins] = await Promise.all([
      this.prisma.moneyAccount.findMany({ orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }] }),
      this.prisma.accountTransaction.groupBy({
        by: ['accountId', 'type'],
        _sum: { amount: true },
        _count: { _all: true },
      }),
      this.prisma.accountTransaction.groupBy({
        by: ['toAccountId'],
        where: { type: DbType.TRANSFER },
        _sum: { amount: true },
        _count: { _all: true },
      }),
    ]);
    return rows.map((a) => {
      let balance = a.openingBalance;
      let transactions = 0;
      for (const g of outs.filter((g) => g.accountId === a.id)) {
        const sum = g._sum.amount ?? 0;
        balance += g.type === DbType.INCOME ? sum : -sum;
        transactions += g._count._all;
      }
      const incoming = ins.find((g) => g.toAccountId === a.id);
      balance += incoming?._sum.amount ?? 0;
      transactions += incoming?._count._all ?? 0;
      return {
        id: a.id,
        name: a.name,
        kind: toKind(a.kind),
        note: a.note,
        openingBalance: a.openingBalance,
        balance,
        isActive: a.isActive,
        transactions,
      };
    });
  }

  async createAccount(input: MoneyAccountInput, admin: AdminUser): Promise<MoneyAccount> {
    const row = await this.prisma.moneyAccount
      .create({ data: this.accountData(input) })
      .catch(duplicateName);
    this.logger.log('money account created', { accountId: row.id, staffId: admin.id });
    return (await this.accounts()).find((a) => a.id === row.id)!;
  }

  async updateAccount(
    id: string,
    input: MoneyAccountInput,
    admin: AdminUser,
  ): Promise<MoneyAccount> {
    await this.prisma.moneyAccount
      .update({ where: { id }, data: this.accountData(input) })
      .catch(notFound('Account'))
      .catch(duplicateName);
    this.logger.log('money account updated', { accountId: id, staffId: admin.id });
    return (await this.accounts()).find((a) => a.id === id)!;
  }

  /** Only accounts without entries; the others are switched off to keep their history. */
  async removeAccount(id: string, admin: AdminUser): Promise<void> {
    const used = await this.prisma.accountTransaction.count({
      where: { OR: [{ accountId: id }, { toAccountId: id }] },
    });
    if (used) {
      throw new ConflictException([
        'This account has transactions, so it can’t be deleted. Switch it off instead.',
      ]);
    }
    await this.prisma.moneyAccount.delete({ where: { id } }).catch(notFound('Account'));
    this.logger.log('money account deleted', { accountId: id, staffId: admin.id });
  }

  // ---------------------------------------------------------------- transactions

  async transactions(f: TransactionFilters): Promise<TransactionsPage> {
    const page = f.page ?? 1;
    const q = f.q?.trim();
    const amount =
      q && /^\d+$/.test(q.replace(/[,৳\s]/g, '')) ? Number(q.replace(/[,৳\s]/g, '')) : null;
    const cats = q
      ? [...Object.entries(EXPENSE_CATEGORIES), ...Object.entries(INCOME_CATEGORIES)]
          .filter(([, c]) => c.label.toLowerCase().includes(q.toLowerCase()))
          .map(([k]) => k)
      : [];
    const search: Prisma.AccountTransactionWhereInput[] = q
      ? [
          {
            OR: [
              { note: { contains: q, mode: 'insensitive' } },
              { account: { name: { contains: q, mode: 'insensitive' } } },
              { toAccount: { name: { contains: q, mode: 'insensitive' } } },
              ...(amount !== null && amount <= 2_000_000_000 ? [{ amount }] : []),
              ...(cats.length ? [{ category: { in: cats } }] : []),
              { category: { startsWith: 'c:', contains: q, mode: 'insensitive' } },
              { party: { contains: q, mode: 'insensitive' } },
            ],
          },
        ]
      : [];
    const where: Prisma.AccountTransactionWhereInput = {
      ...(search.length ? { AND: search } : {}),
      ...(f.type ? { type: f.type.toUpperCase() as DbType } : {}),
      ...(f.accountId ? { OR: [{ accountId: f.accountId }, { toAccountId: f.accountId }] } : {}),
      ...(f.category ? { category: f.category } : {}),
      ...(f.from || f.to
        ? {
            occurredOn: {
              ...(f.from ? { gte: dayToDate(f.from) } : {}),
              ...(f.to ? { lte: dayToDate(f.to) } : {}),
            },
          }
        : {}),
    };
    const [total, rows, sums] = await Promise.all([
      this.prisma.accountTransaction.count({ where }),
      this.prisma.accountTransaction.findMany({
        where,
        include: txInclude,
        orderBy: [{ occurredOn: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      this.prisma.accountTransaction.groupBy({ by: ['type'], where, _sum: { amount: true } }),
    ]);
    const sum = (t: DbType) => sums.find((s) => s.type === t)?._sum.amount ?? 0;
    return {
      items: rows.map(toTransaction),
      page,
      pageSize: PAGE_SIZE,
      total,
      totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
      totals: { income: sum(DbType.INCOME), expense: sum(DbType.EXPENSE) },
    };
  }

  async addTransaction(input: TransactionInput, admin: AdminUser): Promise<AccountTransaction> {
    const data = await this.checkTransaction(input);
    await this.assertOpen(input.date);
    const row = await this.prisma.accountTransaction.create({
      data: { ...data, createdById: admin.id, createdByName: admin.name },
      include: txInclude,
    });
    this.logger.log('transaction recorded', {
      transactionId: row.id,
      type: input.type,
      staffId: admin.id,
    });
    return toTransaction(row);
  }

  async removeTransaction(id: string, admin: AdminUser): Promise<void> {
    // entries made by Suppliers or Salary & bills are deleted there (they keep both in step)
    const linked = await this.prisma.accountTransaction.findUnique({
      where: { id },
      select: {
        occurredOn: true,
        supplierPurchase: { select: { id: true } },
        supplierPayment: { select: { id: true } },
        salaryPayment: { select: { id: true } },
        billPayment: { select: { id: true } },
      },
    });
    if (linked?.supplierPurchase || linked?.supplierPayment)
      throw new ConflictException(
        'This entry belongs to a supplier purchase or payment. Delete it in Suppliers.',
      );
    if (linked?.salaryPayment || linked?.billPayment)
      throw new ConflictException(
        'This entry belongs to a salary or bill payment. Delete it in Salary & bills.',
      );
    if (linked) await this.assertOpen(dateToDay(linked.occurredOn));
    await this.prisma.accountTransaction.delete({ where: { id } }).catch(notFound('Transaction'));
    this.logger.log('transaction deleted', { transactionId: id, staffId: admin.id });
  }

  /** Change an entry made in Accounts (Suppliers / Salary entries are changed there). */
  async updateTransaction(
    id: string,
    input: TransactionInput,
    admin: AdminUser,
  ): Promise<AccountTransaction> {
    const old = await this.prisma.accountTransaction.findUnique({
      where: { id },
      include: txInclude,
    });
    if (!old) throw new NotFoundException('Transaction not found');
    if (linkOf(old))
      throw new ConflictException('This entry was made in Suppliers or Salary. Change it there.');
    const data = await this.checkTransaction(input);
    await this.assertOpen(dateToDay(old.occurredOn));
    await this.assertOpen(input.date);
    const row = await this.prisma.accountTransaction.update({
      where: { id },
      data,
      include: txInclude,
    });
    this.logger.log('transaction changed', { transactionId: id, staffId: admin.id });
    return toTransaction(row);
  }

  // ---------------------------------------------------------------- month locks

  /**
   * Past months lock by themselves (the Accounts demo): nothing dated in one can be added, changed
   * or deleted until it is unlocked. Used by every Accounts write (entries, salary, bills, suppliers).
   */
  async assertOpen(day: string, plan?: AccountsPlan): Promise<void> {
    const month = day.slice(0, 7);
    const thisMonth = dhakaToday().slice(0, 7);
    if (month >= thisMonth) return;
    const { unlocked } = plan ?? (await this.plan());
    if (isMonthLocked(month, thisMonth, unlocked))
      throw new ConflictException(
        `${monthLabel(month)} is locked. Unlock the month first, then make the change.`,
      );
  }

  async setLock(month: string, locked: boolean, admin: AdminUser): Promise<AccountsPlan> {
    const plan = await this.plan();
    const unlocked = new Set(plan.unlocked);
    if (locked) unlocked.delete(month);
    else unlocked.add(month);
    const thisMonth = dhakaToday().slice(0, 7);
    // keep only past months (the current one is never locked); newest 24
    const list = [...unlocked]
      .filter((m) => m < thisMonth)
      .sort()
      .slice(-24);
    const saved = await this.savePlan({ ...plan, unlocked: list });
    this.logger.log(locked ? 'month locked' : 'month unlocked', { month, staffId: admin.id });
    return saved;
  }

  // ---------------------------------------------------------------- expense categories

  /** Expenses → Categories: add the shop's own, take unused ones off the list. */
  async setCategories(
    input: { custom: string[]; hidden: string[] },
    admin: AdminUser,
  ): Promise<AccountsPlan> {
    const plan = await this.plan();
    const custom: string[] = [];
    for (const raw of input.custom) {
      const name = raw.replace(/\s+/g, ' ').trim();
      if (!name) continue;
      if (name.length > CUSTOM_CATEGORY_MAX)
        throw new BadRequestException([
          `A category name is at most ${CUSTOM_CATEGORY_MAX} letters.`,
        ]);
      const builtIn = Object.values(EXPENSE_CATEGORIES).some(
        (c) => c.label.toLowerCase() === name.toLowerCase(),
      );
      if (builtIn || custom.some((c) => c.toLowerCase() === name.toLowerCase()))
        throw new BadRequestException([`"${name}" is already on the list.`]);
      custom.push(name);
    }
    if (custom.length > 40) throw new BadRequestException(['Up to 40 categories of your own.']);
    const hidden = [...new Set(input.hidden)].filter(
      (k): k is ExpenseCategory =>
        k in EXPENSE_CATEGORIES && !SYSTEM_EXPENSE_CATEGORIES.includes(k as ExpenseCategory),
    );
    // a category with entries stays (removed own ones / hidden built-ins must be unused)
    const gone = [
      ...(plan.customExpenses ?? [])
        .filter((c) => !custom.includes(c))
        .map((c) => customCategoryKey(c)),
      ...hidden.filter((k) => !(plan.hiddenExpenses ?? []).includes(k)),
    ];
    if (gone.length) {
      const used = await this.prisma.accountTransaction.findFirst({
        where: { type: DbType.EXPENSE, category: { in: gone } },
        select: { category: true },
      });
      if (used)
        throw new ConflictException(
          `"${categoryLabel('expense', used.category)}" has entries, so it can't be removed.`,
        );
    }
    const saved = await this.savePlan({ ...plan, customExpenses: custom, hiddenExpenses: hidden });
    this.logger.log('expense categories saved', { staffId: admin.id });
    return saved;
  }

  // ---------------------------------------------------------------- year report

  /** Accounts Overview → Year report: each month's money in and out and the balance at its end. */
  async year(year?: number, now = new Date()): Promise<AccountsYear> {
    const today = dhakaToday(now);
    const currentYear = Number(today.slice(0, 4));
    const first = await this.prisma.accountTransaction.findFirst({
      orderBy: { occurredOn: 'asc' },
      select: { occurredOn: true },
    });
    const firstYear = first
      ? Math.min(currentYear, first.occurredOn.getUTCFullYear())
      : currentYear;
    const y = year && year >= firstYear && year <= currentYear ? year : currentYear;
    const from = `${y}-01-01`;
    const to = y === currentYear ? today : `${y}-12-31`;
    const [accounts, opening, sums] = await Promise.all([
      this.prisma.moneyAccount.findMany({ select: { id: true, openingBalance: true } }),
      this.balancesBefore(from),
      this.prisma.accountTransaction.groupBy({
        by: ['occurredOn', 'type', 'category'],
        where: {
          occurredOn: { gte: dayToDate(from), lte: dayToDate(to) },
          type: { in: [DbType.INCOME, DbType.EXPENSE] },
        },
        _sum: { amount: true },
      }),
    ]);
    let balance = accounts.reduce((n, a) => n + a.openingBalance + (opening.get(a.id) ?? 0), 0);
    const lastMonth = to.slice(0, 7);
    const months: AccountsYear['months'] = [];
    const exp = new Map<string, number>();
    const inc = new Map<string, number>();
    for (let k = 1; k <= 12; k++) {
      const key = `${y}-${pad2(k)}`;
      if (key > lastMonth) break;
      const row = {
        key,
        label: monthLabel(key),
        income: 0,
        expense: 0,
        stock: 0,
        salary: 0,
        withdrawal: 0,
        repay: 0,
        balance: 0,
      };
      for (const r of sums) {
        if (dateToDay(r.occurredOn).slice(0, 7) !== key) continue;
        const amount = r._sum.amount ?? 0;
        const cat = r.category ?? 'other';
        if (r.type === DbType.INCOME) {
          row.income += amount;
          inc.set(cat, (inc.get(cat) ?? 0) + amount);
          continue;
        }
        if (cat === 'stock') row.stock += amount;
        else if (cat === 'salary') row.salary += amount;
        else if (cat === 'withdrawal') row.withdrawal += amount;
        else if (cat === 'loan_repay') row.repay += amount;
        else {
          row.expense += amount;
          exp.set(cat, (exp.get(cat) ?? 0) + amount);
        }
      }
      balance += row.income - row.expense - row.stock - row.salary - row.withdrawal - row.repay;
      row.balance = balance;
      months.push(row);
    }
    const list = (m: Map<string, number>, type: 'income' | 'expense') =>
      [...m]
        .map(([c, amount]) => ({ label: categoryLabel(type, c), amount }))
        .filter((x) => x.amount > 0)
        .sort((a, b) => b.amount - a.amount);
    return {
      year: y,
      firstYear,
      currentYear,
      months,
      expenses: list(exp, 'expense'),
      incomes: list(inc, 'income'),
    };
  }

  /** Every lender: borrowed (income "Loan received") and paid back (expense "Loan repaid"). */
  async loans(): Promise<LoanRow[]> {
    const rows = await this.prisma.accountTransaction.groupBy({
      by: ['type', 'party'],
      where: {
        OR: [
          { type: DbType.INCOME, category: 'loan' },
          { type: DbType.EXPENSE, category: 'loan_repay' },
        ],
      },
      _sum: { amount: true },
      _max: { occurredOn: true },
    });
    const m = new Map<string, LoanRow>();
    for (const r of rows) {
      const name = r.party?.trim() || 'Unnamed';
      const key = name.toLowerCase();
      const e = m.get(key) ?? { name, got: 0, paid: 0, left: 0, last: null };
      const amount = r._sum.amount ?? 0;
      if (r.type === DbType.INCOME) {
        e.got += amount;
        const last = r._max.occurredOn ? dateToDay(r._max.occurredOn) : null;
        if (last && (!e.last || last > e.last)) e.last = last;
      } else e.paid += amount;
      m.set(key, e);
    }
    return [...m.values()]
      .map((e) => ({ ...e, left: e.got - e.paid }))
      .sort((a, b) => b.left - a.left);
  }

  /**
   * The Accounts Overview (client's Accounts demo): balances, the month's money in and out per
   * category, the month before up to the same day, latest entries, budgets and owner salary.
   * A past month shows the balances at its last day.
   */
  async overview(month?: string, now = new Date()): Promise<AccountsOverview> {
    const today = dhakaToday(now);
    const thisMonth = today.slice(0, 7);
    const key = month && month < thisMonth ? month : thisMonth;
    const current = key === thisMonth;
    const daysInMonth = monthDays(key);
    const day = current ? Number(today.slice(8, 10)) : daysInMonth;
    const to = `${key}-${pad2(day)}`;
    const prevKey = shiftMonth(key, -1);
    const prevTo = `${prevKey}-${pad2(Math.min(day, monthDays(prevKey)))}`;
    const monthRange = { gte: dayToDate(`${key}-01`), lte: dayToDate(to) };
    const [accounts, sums, prevSums, recent, later, laterIn, plan] = await Promise.all([
      this.accounts(),
      this.prisma.accountTransaction.groupBy({
        by: ['type', 'category'],
        where: { occurredOn: monthRange, type: { in: [DbType.INCOME, DbType.EXPENSE] } },
        _sum: { amount: true },
        _count: true,
      }),
      this.prisma.accountTransaction.groupBy({
        by: ['type'],
        where: {
          occurredOn: { gte: dayToDate(`${prevKey}-01`), lte: dayToDate(prevTo) },
          type: { in: [DbType.INCOME, DbType.EXPENSE] },
        },
        _sum: { amount: true },
      }),
      this.prisma.accountTransaction.findMany({
        where: current ? undefined : { occurredOn: monthRange },
        include: txInclude,
        orderBy: [{ occurredOn: 'desc' }, { createdAt: 'desc' }],
        take: 8,
      }),
      // what changed each account after a past month, to show its balance at the month's end
      current
        ? Promise.resolve([])
        : this.prisma.accountTransaction.groupBy({
            by: ['accountId', 'type'],
            where: { occurredOn: { gt: dayToDate(to) } },
            _sum: { amount: true },
          }),
      current
        ? Promise.resolve([])
        : this.prisma.accountTransaction.groupBy({
            by: ['toAccountId'],
            where: { occurredOn: { gt: dayToDate(to) }, type: DbType.TRANSFER },
            _sum: { amount: true },
          }),
      this.plan(),
    ]);
    const after = new Map<string, number>();
    for (const r of later) {
      const amount = r._sum.amount ?? 0;
      const change = r.type === DbType.INCOME ? amount : -amount;
      after.set(r.accountId, (after.get(r.accountId) ?? 0) + change);
    }
    for (const r of laterIn) {
      if (!r.toAccountId) continue;
      after.set(r.toAccountId, (after.get(r.toAccountId) ?? 0) + (r._sum.amount ?? 0));
    }
    const shown = accounts.map((a) => ({ ...a, balance: a.balance - (after.get(a.id) ?? 0) }));
    let income = 0;
    let expense = 0;
    let plExpense = 0;
    const entries = { income: 0, expense: 0 };
    const byCategory: AccountsOverview['month']['byCategory'] = [];
    for (const s of sums) {
      const amount = s._sum.amount ?? 0;
      const type = s.type === DbType.INCOME ? 'income' : 'expense';
      entries[type] += s._count;
      if (type === 'income') income += amount;
      else {
        expense += amount;
        if (isPlCategory('expense', s.category)) plExpense += amount;
      }
      const category = s.category ?? 'other';
      byCategory.push({
        type,
        category,
        label: categoryLabel(type, category),
        amount,
        count: s._count,
      });
    }
    byCategory.sort((x, y) => y.amount - x.amount);
    const prevOf = (t: DbType) => prevSums.find((p) => p.type === t)?._sum.amount ?? 0;
    return {
      accounts: shown,
      total: shown.filter((a) => a.isActive).reduce((n, a) => n + a.balance, 0),
      month: {
        key,
        label: monthLabel(key),
        current,
        day,
        daysInMonth,
        income,
        expense,
        plExpense,
        byCategory,
        entries,
      },
      previous: {
        key: prevKey,
        label: monthLabel(prevKey),
        income: prevOf(DbType.INCOME),
        expense: prevOf(DbType.EXPENSE),
      },
      recent: recent.map(toTransaction),
      plan,
    };
  }

  /**
   * One month of entries for the Cash book, Income and Expenses screens (client's Accounts demo):
   * all entries up to today (or the month's last day), each account's balance when the month
   * began, the month before up to the same day, and the last 30 days' balances (sparklines).
   */
  async month(month?: string, now = new Date()): Promise<AccountsMonth> {
    const today = dhakaToday(now);
    const thisMonth = today.slice(0, 7);
    const key = month && month < thisMonth ? month : thisMonth;
    const current = key === thisMonth;
    const daysInMonth = monthDays(key);
    const day = current ? Number(today.slice(8, 10)) : daysInMonth;
    const from = `${key}-01`;
    const to = `${key}-${pad2(day)}`;
    const prevKey = shiftMonth(key, -1);
    const prevTo = `${prevKey}-${pad2(Math.min(day, monthDays(prevKey)))}`;
    const sparkFrom = dhakaToday(new Date(now.getTime() - 29 * 86_400_000));
    const [accounts, opening, sparkOpening, rows, sparkRows, prevSums, plan, loans, use] =
      await Promise.all([
        this.accounts(),
        this.balancesBefore(from),
        this.balancesBefore(sparkFrom),
        this.prisma.accountTransaction.findMany({
          where: { occurredOn: { gte: dayToDate(from), lte: dayToDate(to) } },
          include: txInclude,
          orderBy: [{ occurredOn: 'asc' }, { createdAt: 'asc' }],
          take: 5000,
        }),
        this.prisma.accountTransaction.findMany({
          where: { occurredOn: { gte: dayToDate(sparkFrom), lte: dayToDate(today) } },
          select: {
            occurredOn: true,
            type: true,
            amount: true,
            accountId: true,
            toAccountId: true,
          },
        }),
        this.prisma.accountTransaction.groupBy({
          by: ['type'],
          where: {
            occurredOn: { gte: dayToDate(`${prevKey}-01`), lte: dayToDate(prevTo) },
            type: { in: [DbType.INCOME, DbType.EXPENSE] },
          },
          _sum: { amount: true },
        }),
        this.plan(),
        this.loans(),
        this.prisma.accountTransaction.groupBy({
          by: ['category'],
          where: { type: DbType.EXPENSE },
          _count: true,
        }),
      ]);
    const last30: Record<string, number[]> = {};
    for (const a of accounts) {
      let balance = a.openingBalance + (sparkOpening.get(a.id) ?? 0);
      const days: number[] = [];
      for (let i = 0; i < 30; i++) {
        const d = dhakaToday(new Date(now.getTime() - (29 - i) * 86_400_000));
        for (const r of sparkRows) {
          if (dateToDay(r.occurredOn) !== d) continue;
          if (r.type === DbType.INCOME && r.accountId === a.id) balance += r.amount;
          else if (r.type === DbType.EXPENSE && r.accountId === a.id) balance -= r.amount;
          else if (r.type === DbType.TRANSFER) {
            if (r.accountId === a.id) balance -= r.amount;
            if (r.toAccountId === a.id) balance += r.amount;
          }
        }
        days.push(balance);
      }
      last30[a.id] = days;
    }
    const prevOf = (t: DbType) => prevSums.find((p) => p.type === t)?._sum.amount ?? 0;
    return {
      month: { key, label: monthLabel(key), current, day, daysInMonth },
      previous: {
        key: prevKey,
        label: monthLabel(prevKey),
        income: prevOf(DbType.INCOME),
        expense: prevOf(DbType.EXPENSE),
      },
      accounts,
      opening: Object.fromEntries(
        accounts.map((a) => [a.id, a.openingBalance + (opening.get(a.id) ?? 0)]),
      ),
      entries: rows.map(toTransaction),
      last30,
      plan,
      loans,
      categoryUse: Object.fromEntries(
        use.filter((u) => u.category).map((u) => [u.category as string, u._count]),
      ),
    };
  }

  /** What every entry before `day` did to each account (add the opening balance). */
  private async balancesBefore(day: string): Promise<Map<string, number>> {
    const where = { occurredOn: { lt: dayToDate(day) } };
    const [outs, ins] = await Promise.all([
      this.prisma.accountTransaction.groupBy({
        by: ['accountId', 'type'],
        where,
        _sum: { amount: true },
      }),
      this.prisma.accountTransaction.groupBy({
        by: ['toAccountId'],
        where: { ...where, type: DbType.TRANSFER },
        _sum: { amount: true },
      }),
    ]);
    const m = new Map<string, number>();
    for (const r of outs) {
      const amount = r._sum.amount ?? 0;
      m.set(r.accountId, (m.get(r.accountId) ?? 0) + (r.type === DbType.INCOME ? amount : -amount));
    }
    for (const r of ins)
      if (r.toAccountId) m.set(r.toAccountId, (m.get(r.toAccountId) ?? 0) + (r._sum.amount ?? 0));
    return m;
  }

  // ---------------------------------------------------------------- budgets & owner salary

  async plan(): Promise<AccountsPlan> {
    const saved = await this.settings.get(PLAN_KEY, DEFAULT_ACCOUNTS_PLAN);
    return { ...DEFAULT_ACCOUNTS_PLAN, ...saved };
  }

  private savePlan(plan: AccountsPlan): Promise<AccountsPlan> {
    return this.settings.set(PLAN_KEY, plan);
  }

  /** Budgets, owner name / salary / photo and salary day (categories and locks have their own calls). */
  async setPlan(input: AccountsPlan, admin: AdminUser): Promise<AccountsPlan> {
    const plan = await this.plan();
    const own = new Set((plan.customExpenses ?? []).map((c) => customCategoryKey(c)));
    const budgets: AccountsPlan['budgets'] = {};
    for (const [k, v] of Object.entries(input.budgets ?? {})) {
      if (!(k in EXPENSE_CATEGORIES) && !own.has(k))
        throw new BadRequestException(['Unknown budget category.']);
      if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > 100_000_000)
        throw new BadRequestException(['A budget is whole taka.']);
      if (v > 0) budgets[k] = v;
    }
    if (input.ownerPhoto !== undefined && !isAccountsUpload(input.ownerPhoto))
      throw new BadRequestException(['Upload the photo again.']);
    const saved = await this.savePlan({
      ...plan,
      budgets,
      ownerName: input.ownerName.trim(),
      ownerSalary: input.ownerSalary,
      salaryDay: input.salaryDay,
      ownerPhoto: input.ownerPhoto === undefined ? (plan.ownerPhoto ?? null) : input.ownerPhoto,
    });
    this.logger.log('accounts plan saved', { staffId: admin.id });
    return saved;
  }

  /** One account's entries, newest first, with the balance after each (demo Accounts page). */
  async statement(id: string): Promise<AccountStatement> {
    const account = (await this.accounts()).find((a) => a.id === id);
    if (!account) throw new NotFoundException(['Account not found.']);
    const rows = await this.prisma.accountTransaction.findMany({
      where: { OR: [{ accountId: id }, { toAccountId: id }] },
      include: txInclude,
      orderBy: [{ occurredOn: 'asc' }, { createdAt: 'asc' }],
    });
    let balance = account.openingBalance;
    const lines = rows.map((r) => {
      const t = toTransaction(r);
      const change =
        t.type === 'income'
          ? t.amount
          : t.type === 'expense'
            ? -t.amount
            : t.toAccount?.id === id
              ? t.amount
              : -t.amount;
      balance += change;
      return { ...t, change, balance };
    });
    return { account, rows: lines.reverse().slice(0, 100) };
  }

  /** Money out by category over the last `days` Dhaka days (demo "Spending · last 30 days"). */
  async spending(days = 30, now = new Date()): Promise<CategoryAmount[]> {
    const to = dhakaToday(now);
    const from = dhakaToday(new Date(now.getTime() - (days - 1) * 86_400_000));
    return (await this.categoryTotals(from, to))
      .filter((t) => t.type === 'expense' && t.amount > 0)
      .map((t) => ({ label: categoryLabel('expense', t.category), amount: t.amount }))
      .sort((a, b) => b.amount - a.amount);
  }

  // ---------------------------------------------------------------- for profit & loss

  /** Profit-and-loss money per Dhaka day in [from, to] (inclusive "YYYY-MM-DD"). */
  async dailyMoney(from: string, to: string): Promise<Map<string, DayMoney>> {
    const rows = await this.prisma.accountTransaction.groupBy({
      by: ['occurredOn', 'type', 'category'],
      where: {
        occurredOn: { gte: dayToDate(from), lte: dayToDate(to) },
        type: { in: [DbType.INCOME, DbType.EXPENSE] },
      },
      _sum: { amount: true },
    });
    const out = new Map<string, DayMoney>();
    for (const r of rows) {
      const day = dateToDay(r.occurredOn);
      const m = out.get(day) ?? { ads: 0, expenses: 0, otherIncome: 0 };
      const amount = r._sum.amount ?? 0;
      if (r.type === DbType.EXPENSE && r.category === 'ads') m.ads += amount;
      else if (r.type === DbType.EXPENSE && isPlCategory('expense', r.category)) {
        m.expenses += amount;
      } else if (r.type === DbType.INCOME && isPlCategory('income', r.category))
        m.otherIncome += amount;
      out.set(day, m);
    }
    return out;
  }

  /** Totals by type + category in [from, to] (the P&L statement's lines). */
  async categoryTotals(
    from: string,
    to: string,
  ): Promise<{ type: TransactionType; category: string | null; amount: number }[]> {
    const rows = await this.prisma.accountTransaction.groupBy({
      by: ['type', 'category'],
      where: {
        occurredOn: { gte: dayToDate(from), lte: dayToDate(to) },
        type: { in: [DbType.INCOME, DbType.EXPENSE] },
      },
      _sum: { amount: true },
    });
    return rows.map((r) => ({
      type: toType(r.type),
      category: r.category,
      amount: r._sum.amount ?? 0,
    }));
  }

  // ---------------------------------------------------------------- helpers

  private accountData(input: MoneyAccountInput) {
    return {
      name: input.name,
      kind: input.kind.toUpperCase() as DbKind,
      note: input.note?.trim() || null,
      openingBalance: input.openingBalance,
      isActive: input.isActive,
    };
  }

  /** The rules the DTO can't check (they depend on the type and on other rows). */
  private async checkTransaction(input: TransactionInput) {
    const errors: string[] = [];
    if (input.date > dhakaToday()) errors.push('The date can’t be in the future.');
    if (input.date < '2000-01-01') errors.push('Choose a date.');
    const categories: Record<string, unknown> =
      input.type === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
    const own =
      input.type === 'expense' && isCustomCategory(input.category)
        ? ((await this.plan()).customExpenses ?? []).some(
            (c) => customCategoryKey(c) === input.category,
          )
        : false;
    if (input.type !== 'transfer' && !(input.category && (input.category in categories || own))) {
      errors.push('Choose a category.');
    }
    const party = input.party?.replace(/\s+/g, ' ').trim() || null;
    const loan =
      (input.type === 'income' && input.category === 'loan') ||
      (input.type === 'expense' && input.category === 'loan_repay');
    if (loan && !party)
      errors.push(input.type === 'income' ? 'Who gave the loan?' : 'Who was the loan paid to?');
    if (party && party.length > 100) errors.push('The name is too long.');
    if (!isAccountsUpload(input.receipt)) errors.push('Upload the receipt photo again.');
    if (input.type === 'transfer') {
      if (!input.toAccountId) errors.push('Choose the account the money goes to.');
      else if (input.toAccountId === input.accountId) {
        errors.push('Choose two different accounts for a transfer.');
      }
    }
    const ids = [
      input.accountId,
      ...(input.type === 'transfer' && input.toAccountId ? [input.toAccountId] : []),
    ];
    const found = await this.prisma.moneyAccount.findMany({
      where: { id: { in: ids }, isActive: true },
      select: { id: true },
    });
    if (found.length !== new Set(ids).size) errors.push('Choose an account that is switched on.');
    if (errors.length) throw new BadRequestException(errors);
    return {
      type: input.type.toUpperCase() as DbType,
      accountId: input.accountId,
      toAccountId: input.type === 'transfer' ? input.toAccountId : null,
      amount: input.amount,
      category: input.type === 'transfer' ? null : input.category,
      note: input.note?.trim() || null,
      party: loan || (input.type === 'income' && input.category === 'cod_payout') ? party : null,
      receipt: input.type === 'expense' ? (input.receipt ?? null) : null,
      occurredOn: dayToDate(input.date),
    };
  }
}

function toTransaction(r: TxRow): AccountTransaction {
  const type = toType(r.type);
  return {
    id: r.id,
    type,
    date: dateToDay(r.occurredOn),
    amount: r.amount,
    account: r.account,
    toAccount: r.toAccount,
    category: r.category,
    categoryLabel: categoryLabel(type, r.category),
    note: r.note,
    party: r.party,
    receipt: r.receipt,
    linked: linkOf(r),
    createdBy: r.createdByName,
    createdAt: r.createdAt.toISOString(),
  };
}

function linkOf(r: TxRow): AccountTransaction['linked'] {
  if (r.supplierPurchase || r.supplierPayment) return 'supplier';
  if (r.salaryPayment) return 'salary';
  if (r.billPayment) return 'bill';
  return null;
}

const notFound =
  (what: string) =>
  (error: unknown): never => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      throw new NotFoundException(`${what} not found`);
    }
    throw error;
  };

function duplicateName(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    throw new ConflictException(['Another account already has this name.']);
  }
  throw error;
}
