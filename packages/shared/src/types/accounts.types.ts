import type { AdminPage } from './admin.types.js';

/**
 * Accounts & finance: where the money is (cash, bKash/Nagad, bank), what came in and went out,
 * and the profit & loss statement. Money is whole taka.
 */

export const MONEY_ACCOUNT_KINDS = ['cash', 'mobile', 'bank'] as const;
export type MoneyAccountKind = (typeof MONEY_ACCOUNT_KINDS)[number];
export const MONEY_ACCOUNT_KIND_LABELS: Record<MoneyAccountKind, string> = {
  cash: 'Cash',
  mobile: 'Mobile banking',
  bank: 'Bank',
};

export const TRANSACTION_TYPES = ['income', 'expense', 'transfer'] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

/**
 * `pl`: counts in profit & loss. Stock purchases don't (products are costed when they sell,
 * from "cost per item"), nor money the owner puts in or takes out, nor courier COD payouts
 * (that money is already order revenue).
 */
export const EXPENSE_CATEGORIES = {
  ads: { label: 'Ads & marketing', pl: true },
  salary: { label: 'Salaries', pl: true },
  rent: { label: 'Rent', pl: true },
  packaging: { label: 'Packaging', pl: true },
  utilities: { label: 'Internet, phone & utilities', pl: true },
  transport: { label: 'Transport', pl: true },
  other: { label: 'Other expense', pl: true },
  stock: { label: 'Stock purchase', pl: false },
  withdrawal: { label: 'Owner withdrawal', pl: false },
} as const;
export type ExpenseCategory = keyof typeof EXPENSE_CATEGORIES;

export const INCOME_CATEGORIES = {
  cod_payout: { label: 'Courier COD payout', pl: false },
  investment: { label: 'Owner investment', pl: false },
  other: { label: 'Other income', pl: true },
} as const;
export type IncomeCategory = keyof typeof INCOME_CATEGORIES;

export const categoryLabel = (type: TransactionType, category: string | null): string => {
  if (type === 'transfer' || !category) return 'Transfer';
  const map: Record<string, { label: string }> =
    type === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
  return map[category]?.label ?? category;
};

export interface MoneyAccount {
  id: string;
  name: string;
  kind: MoneyAccountKind;
  note: string | null;
  openingBalance: number;
  /** opening + income − expenses ± transfers */
  balance: number;
  isActive: boolean;
  transactions: number;
}

export interface MoneyAccountInput {
  name: string;
  kind: MoneyAccountKind;
  note: string | null;
  openingBalance: number;
  isActive: boolean;
}

export interface AccountTransaction {
  id: string;
  type: TransactionType;
  /** Dhaka calendar day, "2026-11-29" */
  date: string;
  amount: number;
  account: { id: string; name: string };
  /** transfers only */
  toAccount: { id: string; name: string } | null;
  category: string | null;
  categoryLabel: string;
  note: string | null;
  createdBy: string | null;
  createdAt: string;
}

export interface TransactionInput {
  type: TransactionType;
  date: string;
  amount: number;
  accountId: string;
  toAccountId: string | null;
  category: string | null;
  note: string | null;
}

export interface TransactionFilters {
  type?: TransactionType;
  accountId?: string;
  category?: string;
  from?: string;
  to?: string;
  page?: number;
}

export interface TransactionsPage extends AdminPage<AccountTransaction> {
  /** over every page of the filtered list */
  totals: { income: number; expense: number };
}

export interface AccountsOverview {
  accounts: MoneyAccount[];
  /** sum of active accounts' balances */
  total: number;
  /** this calendar month (Dhaka) */
  month: { label: string; income: number; expense: number; plExpense: number };
  recent: AccountTransaction[];
}

/** Totals of profit-and-loss items for one day (used by Reports' Daily P&L). */
export interface DayMoney {
  ads: number;
  /** other P&L expenses */
  expenses: number;
  otherIncome: number;
}

export const PL_PERIODS = {
  this_month: 'This month',
  last_month: 'Last month',
  '30': 'Last 30 days',
  '90': 'Last 90 days',
  '365': 'Last 365 days',
} as const;
export type PlPeriod = keyof typeof PL_PERIODS;
/** Display order (object key order would put the numeric keys first). */
export const PL_PERIOD_ORDER: PlPeriod[] = ['this_month', 'last_month', '30', '90', '365'];

export interface ProfitAndLoss {
  period: PlPeriod;
  /** inclusive Dhaka days */
  from: string;
  to: string;
  orders: {
    delivered: number;
    returned: number;
    /** delivered sales incl. delivery charge, plus advances kept on returns */
    revenue: number;
    productCost: number;
    courier: number;
    returnLoss: number;
    grossProfit: number;
  };
  expenses: { category: ExpenseCategory; label: string; amount: number }[];
  totalExpenses: number;
  otherIncome: number;
  netProfit: number;
  /** recorded in the period but not part of profit (stock, withdrawals, payouts, investment) */
  notInProfit: { label: string; amount: number }[];
  /** sold lines without a "cost per item": counted at ৳0 product cost */
  missingCost: number;
}

/** One line of an account statement: the entry, what it did to this account, the balance after. */
export interface StatementRow extends AccountTransaction {
  /** + money in, − money out (for this account) */
  change: number;
  balance: number;
}

export interface AccountStatement {
  account: MoneyAccount;
  /** newest first (at most 100) */
  rows: StatementRow[];
}

export interface CategoryAmount {
  label: string;
  amount: number;
}
