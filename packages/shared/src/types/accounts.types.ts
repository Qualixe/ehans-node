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
  /** words in the note or account name, or an exact amount */
  q?: string;
}

export interface TransactionsPage extends AdminPage<AccountTransaction> {
  /** over every page of the filtered list */
  totals: { income: number; expense: number };
}

export interface AccountsOverview {
  accounts: MoneyAccount[];
  /** sum of active accounts' balances (now, or at the end of a past month) */
  total: number;
  /** the month shown (Dhaka), this one unless asked for another */
  month: {
    /** "2026-11" */
    key: string;
    label: string;
    /** the current month */
    current: boolean;
    /** last day counted: today, or the month's last day */
    day: number;
    daysInMonth: number;
    income: number;
    expense: number;
    plExpense: number;
    /** income / expense totals per category (transfers left out) */
    byCategory: { type: 'income' | 'expense'; category: string; label: string; amount: number }[];
    entries: { income: number; expense: number };
  };
  /** the month before, up to the same day of the month */
  previous: { key: string; label: string; income: number; expense: number };
  /** newest first: the latest entries, or the month's for a past month */
  recent: AccountTransaction[];
  plan: AccountsPlan;
}

/**
 * One month of entries (Accounts → Cash book, Income, Expenses): every entry up to the last day
 * counted, each account's balance when the month began, and the last 30 days' closing balances.
 */
export interface AccountsMonth {
  month: { key: string; label: string; current: boolean; day: number; daysInMonth: number };
  /** the month before, up to the same day of the month */
  previous: { key: string; label: string; income: number; expense: number };
  /** current balances */
  accounts: MoneyAccount[];
  /** account id → balance at the start of the month */
  opening: Record<string, number>;
  /** oldest first */
  entries: AccountTransaction[];
  /** account id → closing balance of each of the last 30 days (oldest first) */
  last30: Record<string, number[]>;
  plan: AccountsPlan;
}

/** Monthly budgets per expense category and the owner's monthly salary (Accounts Overview). */
export interface AccountsPlan {
  /** taka per month; categories left out have no budget */
  budgets: Partial<Record<ExpenseCategory, number>>;
  ownerName: string;
  /** 0 = not set; owner withdrawals are counted against it */
  ownerSalary: number;
  /** day of the month staff salary is paid (1–28) */
  salaryDay: number;
}

export const DEFAULT_ACCOUNTS_PLAN: AccountsPlan = {
  budgets: {},
  ownerName: '',
  ownerSalary: 0,
  salaryDay: 5,
};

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

// ---------------------------------------------------------------- suppliers

export interface SupplierInput {
  name: string;
  phone: string | null;
  address: string | null;
  note: string | null;
}

export interface SupplierRow extends SupplierInput {
  id: string;
  bought: number;
  /** bought this month (Dhaka) */
  monthBought: number;
  paid: number;
  /** bought − paid (never below zero) */
  due: number;
  /** Dhaka day of the last purchase */
  lastPurchase: string | null;
  /** products bought from them (up to 6) */
  products: { id: string; name: string; image: string | null }[];
}

export interface SupplierPurchaseRow {
  id: string;
  supplier: { id: string; name: string };
  date: string;
  items: { productId: string | null; name: string; quantity: number; unitCost: number }[];
  total: number;
  paid: number;
  note: string | null;
  stockAdded: boolean;
}

export interface SupplierPaymentRow {
  id: string;
  date: string;
  amount: number;
  account: string;
  note: string | null;
}

export interface SuppliersPage {
  suppliers: SupplierRow[];
  /** newest first, up to 30 */
  purchases: SupplierPurchaseRow[];
  month: { bought: number; purchases: number; paid: number };
}

export interface SupplierDetail extends SupplierRow {
  purchases: SupplierPurchaseRow[];
  payments: SupplierPaymentRow[];
}

/** What can be bought in: products with their variants and current cost. */
export interface StockChoice {
  productId: string;
  variantId: string | null;
  name: string;
  image: string | null;
  costPerItem: number | null;
  stock: number;
}

export interface SupplierPurchaseInput {
  supplierId: string;
  /** Dhaka day */
  date: string;
  items: { productId: string; variantId: string | null; quantity: number; unitCost: number }[];
  /** paid now (the rest is due) */
  paid: number;
  /** the account it's paid from (needed when paid > 0) */
  accountId: string | null;
  note: string | null;
  /** add the pieces to stock */
  addStock: boolean;
  /** set each product's cost per item to this price */
  updateCost: boolean;
}

export interface SupplierPaymentInput {
  date: string;
  amount: number;
  accountId: string;
  note: string | null;
}

// ---------------------------------------------------------------- salary & bills

export interface EmployeeInput {
  name: string;
  role: string | null;
  phone: string | null;
  salary: number;
  /** Dhaka day */
  joinedOn: string | null;
  accountId: string | null;
  isActive: boolean;
}

export interface PayrollPayment {
  id: string;
  kind: 'salary' | 'advance';
  date: string;
  amount: number;
  account: string;
  note: string | null;
}

export interface PayrollEmployee extends EmployeeInput {
  id: string;
  advances: number;
  paid: number;
  /** salary − advances − paid (never below zero) */
  left: number;
  /** paid more than the salary */
  over: number;
  payments: PayrollPayment[];
}

export const BILL_KINDS = { rent: 'Rent', utility: 'Utility bill', other: 'Other' } as const;
export type BillKind = keyof typeof BILL_KINDS;

export interface BillInput {
  name: string;
  kind: BillKind;
  /** usual monthly amount */
  amount: number;
  /** day of the month it is due, 1–28 (left out = 1) */
  dueDay?: number;
  isActive: boolean;
}

export interface PayrollBill extends BillInput {
  id: string;
  dueDay: number;
  paid: number;
  payments: { id: string; date: string; amount: number; account: string; note: string | null }[];
}

export interface PayrollMonth {
  /** "2026-11" */
  month: string;
  /** this month on the shop's clock */
  current: string;
  employees: PayrollEmployee[];
  bills: PayrollBill[];
  /** employees with no pay this month and switched off are left out */
}

export interface PayrollPaymentInput {
  month: string;
  kind: 'salary' | 'advance';
  amount: number;
  date: string;
  accountId: string;
  note: string | null;
}

export interface BillPaymentInput {
  month: string;
  amount: number;
  date: string;
  accountId: string;
  note: string | null;
}
