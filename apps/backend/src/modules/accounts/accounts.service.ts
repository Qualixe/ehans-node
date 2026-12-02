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
  type AccountsOverview,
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
  categoryLabel,
} from '@ehans/shared';
import {
  MoneyAccountKind as DbKind,
  Prisma,
  TransactionType as DbType,
} from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';

const PAGE_SIZE = 25;
const toType = (t: DbType) => t.toLowerCase() as TransactionType;
const toKind = (k: DbKind) => k.toLowerCase() as MoneyAccountKind;

/** "2026-11-29" ↔ a DATE column (stored as midnight UTC of that calendar day). */
export const dayToDate = (day: string) => new Date(`${day}T00:00:00Z`);
export const dateToDay = (date: Date) => date.toISOString().slice(0, 10);
/** Today on the shop's clock (Asia/Dhaka, UTC+6, no daylight saving). */
export const dhakaToday = (now = new Date()) =>
  new Date(now.getTime() + 6 * 3600_000).toISOString().slice(0, 10);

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

const txInclude = {
  account: { select: { id: true, name: true } },
  toAccount: { select: { id: true, name: true } },
} as const;
type TxRow = Prisma.AccountTransactionGetPayload<{ include: typeof txInclude }>;

const plExpenseKeys = (Object.keys(EXPENSE_CATEGORIES) as ExpenseCategory[]).filter(
  (k) => EXPENSE_CATEGORIES[k].pl,
);

/**
 * Accounts & finance: money accounts with live balances, income / expense / transfer entries,
 * and the per-day totals the profit & loss and the reports use. Exported for the orders module.
 */
@Injectable()
export class AccountsService {
  private readonly logger = new Logger(AccountsService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ---------------------------------------------------------------- money accounts

  async accounts(): Promise<MoneyAccount[]> {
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
    const where: Prisma.AccountTransactionWhereInput = {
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
    await this.prisma.accountTransaction.delete({ where: { id } }).catch(notFound('Transaction'));
    this.logger.log('transaction deleted', { transactionId: id, staffId: admin.id });
  }

  async overview(now = new Date()): Promise<AccountsOverview> {
    const today = dhakaToday(now);
    const monthStart = `${today.slice(0, 8)}01`;
    const [accounts, sums, recent] = await Promise.all([
      this.accounts(),
      this.prisma.accountTransaction.groupBy({
        by: ['type', 'category'],
        where: { occurredOn: { gte: dayToDate(monthStart), lte: dayToDate(today) } },
        _sum: { amount: true },
      }),
      this.prisma.accountTransaction.findMany({
        include: txInclude,
        orderBy: [{ occurredOn: 'desc' }, { createdAt: 'desc' }],
        take: 8,
      }),
    ]);
    let income = 0;
    let expense = 0;
    let plExpense = 0;
    for (const s of sums) {
      const amount = s._sum.amount ?? 0;
      if (s.type === DbType.INCOME) income += amount;
      if (s.type === DbType.EXPENSE) {
        expense += amount;
        if (plExpenseKeys.includes(s.category as ExpenseCategory)) plExpense += amount;
      }
    }
    return {
      accounts,
      total: accounts.filter((a) => a.isActive).reduce((n, a) => n + a.balance, 0),
      month: {
        label: `${MONTHS[Number(today.slice(5, 7)) - 1]} ${today.slice(0, 4)}`,
        income,
        expense,
        plExpense,
      },
      recent: recent.map(toTransaction),
    };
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
      else if (r.type === DbType.EXPENSE && plExpenseKeys.includes(r.category as ExpenseCategory)) {
        m.expenses += amount;
      } else if (r.type === DbType.INCOME && r.category === 'other') m.otherIncome += amount;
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
    if (input.type !== 'transfer' && !(input.category && input.category in categories)) {
      errors.push('Choose a category.');
    }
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
    createdBy: r.createdByName,
    createdAt: r.createdAt.toISOString(),
  };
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
