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
  ads: { label: 'Facebook ads', pl: true },
  marketing: { label: 'Marketing cost', pl: true },
  packaging: { label: 'Packaging', pl: true },
  accessories: { label: 'Accessories', pl: true },
  courier: { label: 'Courier charge', pl: true },
  transport: { label: 'Transport', pl: true },
  snacks: { label: 'Employee snacks', pl: true },
  mobile_bill: { label: 'Mobile bill', pl: true },
  wifi: { label: 'WiFi bill', pl: true },
  electricity: { label: 'Electricity bill', pl: true },
  rent: { label: 'Office rent', pl: true },
  website: { label: 'Website maintenance', pl: true },
  office_setup: { label: 'Office setup & interior', pl: true },
  refund: { label: 'Customer refund', pl: true },
  bank_charges: { label: 'Bank & bKash charges', pl: true },
  savings: { label: 'DPS / Savings', pl: false },
  other: { label: 'Others', pl: true },
  utilities: { label: 'Internet, phone & utilities', pl: true },
  salary: { label: 'Salaries', pl: true },
  stock: { label: 'Stock purchase', pl: false },
  withdrawal: { label: 'Owner withdrawal', pl: false },
  loan_repay: { label: 'Loan repaid', pl: false },
} as const;
export type ExpenseCategory = keyof typeof EXPENSE_CATEGORIES;

/** Made by other screens (Salary, Suppliers, Owner withdrawal, Repay loan): never hidden from lists. */
export const SYSTEM_EXPENSE_CATEGORIES: readonly ExpenseCategory[] = [
  'salary',
  'stock',
  'withdrawal',
  'loan_repay',
];

/**
 * Expense categories the shop adds itself (Expenses → Categories) are stored as "c:<name>", so
 * the label needs no lookup. They count in profit & loss.
 */
export const CUSTOM_CATEGORY_PREFIX = 'c:';
export const CUSTOM_CATEGORY_MAX = 28;
export const customCategoryKey = (name: string) => `${CUSTOM_CATEGORY_PREFIX}${name.trim()}`;
export const isCustomCategory = (key: string | null | undefined): key is string =>
  !!key && key.startsWith(CUSTOM_CATEGORY_PREFIX) && key.length > CUSTOM_CATEGORY_PREFIX.length;

export const INCOME_CATEGORIES = {
  cod_payout: { label: 'COD payout', pl: false },
  online_payment: { label: 'Online payment', pl: false },
  cash_sale: { label: 'Cash sale', pl: false },
  investment: { label: 'Owner investment', pl: false },
  loan: { label: 'Loan received', pl: false },
  refund_received: { label: 'Refund received', pl: true },
  adjustment: { label: 'Balance adjustment', pl: false },
  other: { label: 'Other income', pl: true },
} as const;
export type IncomeCategory = keyof typeof INCOME_CATEGORIES;

/** Counts in profit & loss: the category's own flag; the shop's own categories always do. */
export const isPlCategory = (
  type: 'income' | 'expense' | 'transfer',
  category: string | null,
): boolean => {
  if (!category || type === 'transfer') return false;
  if (type === 'expense' && isCustomCategory(category)) return true;
  const map: Record<string, { pl: boolean }> =
    type === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
  return map[category]?.pl ?? false;
};

export const categoryLabel = (type: TransactionType, category: string | null): string => {
  if (type === 'transfer' || !category) return 'Transfer';
  if (isCustomCategory(category)) return category.slice(CUSTOM_CATEGORY_PREFIX.length);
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
  /** who gave the loan / who it was paid back to, or the courier of a COD payout */
  party: string | null;
  /** receipt photo (/uploads/accounts/…) */
  receipt: string | null;
  /** made by Suppliers or Salary & bills: changed and deleted there */
  linked: 'supplier' | 'salary' | 'bill' | null;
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
  party?: string | null;
  receipt?: string | null;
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
    /** income / expense totals and entry counts per category (transfers left out) */
    byCategory: {
      type: 'income' | 'expense';
      category: string;
      label: string;
      amount: number;
      count: number;
    }[];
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
  /** every lender, all time (Income → Loans) */
  loans: LoanRow[];
  /** entries per expense category, all time (Expenses → Categories) */
  categoryUse: Record<string, number>;
}

/** Monthly budgets per expense category and the owner's monthly salary (Accounts Overview). */
export interface AccountsPlan {
  /** taka per month; categories left out have no budget */
  budgets: Partial<Record<string, number>>;
  ownerName: string;
  /** 0 = not set; owner withdrawals are counted against it */
  ownerSalary: number;
  /** day of the month staff salary is paid (1–28) */
  salaryDay: number;
  /** /uploads/accounts/… */
  ownerPhoto?: string | null;
  /** the shop's own expense categories (names; stored on entries as "c:<name>") */
  customExpenses?: string[];
  /** built-in expense categories taken off the pick list (only unused ones) */
  hiddenExpenses?: string[];
  /** past months opened again for changes (past months lock by themselves) */
  unlocked?: string[];
}

export const DEFAULT_ACCOUNTS_PLAN: AccountsPlan = {
  budgets: {},
  ownerName: '',
  ownerSalary: 0,
  salaryDay: 5,
  ownerPhoto: null,
  customExpenses: [],
  hiddenExpenses: [],
  unlocked: [],
};

/** Past months are locked unless opened again (the Accounts demo's isLocked). */
export const isMonthLocked = (
  month: string,
  currentMonth: string,
  unlocked: readonly string[] = [],
) => month < currentMonth && !unlocked.includes(month);

/** The expense categories to pick from, in the demo's order: built-ins not hidden, then the shop's own. */
export const expenseCategoryChoices = (
  plan: Pick<AccountsPlan, 'customExpenses' | 'hiddenExpenses'>,
): { key: string; label: string; custom: boolean }[] => [
  ...(Object.keys(EXPENSE_CATEGORIES) as ExpenseCategory[])
    .filter(
      (k) =>
        !SYSTEM_EXPENSE_CATEGORIES.includes(k) &&
        k !== 'utilities' &&
        !(plan.hiddenExpenses ?? []).includes(k),
    )
    .map((k) => ({ key: k, label: EXPENSE_CATEGORIES[k].label, custom: false })),
  ...(plan.customExpenses ?? []).map((n) => ({
    key: customCategoryKey(n),
    label: n,
    custom: true,
  })),
];

/** One year of money, month by month (Accounts Overview → Year report). */
export interface AccountsYear {
  year: number;
  /** the first year with entries (or this one) */
  firstYear: number;
  currentYear: number;
  months: {
    /** "2026-11" */
    key: string;
    label: string;
    income: number;
    /** expenses other than the four below */
    expense: number;
    stock: number;
    salary: number;
    withdrawal: number;
    repay: number;
    /** all accounts at the month's end (today for this month) */
    balance: number;
  }[];
  expenses: { label: string; amount: number }[];
  incomes: { label: string; amount: number }[];
}

/** Money borrowed per lender (Income → Loans). */
export interface LoanRow {
  name: string;
  got: number;
  paid: number;
  left: number;
  /** last day money was borrowed */
  last: string | null;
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
  expenses: { category: string; label: string; amount: number }[];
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
  whatsapp?: string | null;
  website?: string | null;
  /** /uploads/accounts/… */
  photo?: string | null;
  /** products they supply (catalog product ids) */
  productIds?: string[];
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
  productIds: string[];
  /** the products they supply that still exist, in productIds order */
  products: { id: string; name: string; image: string | null }[];
}

export interface SupplierPurchaseRow {
  id: string;
  supplier: { id: string; name: string };
  date: string;
  /** quantity 0 = pieces not given; total = what the line cost */
  items: {
    productId: string | null;
    name: string;
    quantity: number;
    unitCost: number;
    total: number;
  }[];
  total: number;
  paid: number;
  /** the account it was paid from (null when nothing was paid with it) */
  account: string | null;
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
  /** newest first, up to 8 */
  purchases: SupplierPurchaseRow[];
  month: { bought: number; purchases: number; paid: number };
}

export interface SupplierDetail extends SupplierRow {
  purchases: SupplierPurchaseRow[];
  payments: SupplierPaymentRow[];
  /** price book notes, keyed by priceBookKey(product name) */
  priceNotes: Record<string, string>;
}

/** Price book: past purchases of one product are matched by its name, case ignored. */
export const priceBookKey = (name: string) => name.trim().toLowerCase();
export const PRICE_NOTE_MAX = 120;
/** at most this many notes per supplier */
export const PRICE_NOTES_MAX = 300;

/** One product in a supplier's price book (the Accounts demo's supPriceBook). */
export interface PriceBookRow {
  key: string;
  name: string;
  /** purchases it was in */
  times: number;
  /** perPiece null when the pieces weren't given */
  last: { date: string; quantity: number; total: number; perPiece: number | null };
  /** the latest earlier price per piece, if there is one */
  before: number | null;
}

/** What was paid per piece for each product, newest purchase first. */
export const supplierPriceBook = (purchases: readonly SupplierPurchaseRow[]): PriceBookRow[] => {
  const map = new Map<string, { name: string; hist: PriceBookRow['last'][] }>();
  // purchases come newest first: reverse, then a stable sort keeps same-day ones in order
  const oldestFirst = [...purchases]
    .reverse()
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  for (const p of oldestFirst)
    for (const i of p.items) {
      const key = priceBookKey(i.name);
      const e = map.get(key) ?? { name: i.name, hist: [] };
      e.hist.push({
        date: p.date,
        quantity: i.quantity,
        total: i.total,
        perPiece: i.quantity ? Math.round((i.total / i.quantity) * 100) / 100 : null,
      });
      map.set(key, e);
    }
  return [...map.entries()]
    .map(([key, e]) => ({
      key,
      name: e.name,
      times: e.hist.length,
      last: e.hist[e.hist.length - 1]!,
      before:
        e.hist
          .slice(0, -1)
          .reverse()
          .find((h) => h.perPiece != null)?.perPiece ?? null,
    }))
    .sort((a, b) => (a.last.date < b.last.date ? 1 : a.last.date > b.last.date ? -1 : 0));
};

/** A catalog product a supplier can supply (supplier pop-up list, purchase name suggestions). */
export interface SupplierProduct {
  id: string;
  name: string;
  image: string | null;
  /** cost per item of its cheapest variant, if set */
  cost: number | null;
}

export interface SupplierPurchaseInput {
  supplierId: string;
  /** Dhaka day */
  date: string;
  /**
   * Any product name (a catalog product when the name matches one, case ignored), pieces
   * (0 = not given) and what the line cost. Website stock is not changed.
   */
  items: { name: string; quantity: number; total: number }[];
  /** always paid in full from this account */
  accountId: string;
  note: string | null;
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
  /** the starting monthly salary (raises are salary changes) */
  salary: number;
  /** Dhaka day */
  joinedOn: string | null;
  accountId: string | null;
  isActive: boolean;
  address?: string | null;
  /** /uploads/accounts/… */
  photo?: string | null;
  /** Dhaka day they left (set with isActive false) */
  leftOn?: string | null;
  leftReason?: string | null;
  /** night shift commission per order (taka) */
  nightRate?: number | null;
}

export const SALARY_ADJUSTMENT_KINDS = ['bonus', 'cut', 'night'] as const;
export type SalaryAdjustmentKind = (typeof SALARY_ADJUSTMENT_KINDS)[number];

export interface SalaryAdjustment {
  id: string;
  kind: SalaryAdjustmentKind;
  amount: number;
  /** night shift: orders × rate */
  nights: number | null;
  rate: number | null;
  note: string | null;
}

export interface SalaryAdjustmentInput {
  month: string;
  kind: SalaryAdjustmentKind;
  amount: number;
  nights?: number | null;
  rate?: number | null;
  note: string | null;
}

/** Replace a month's night shift, bonus and cut at once (the Pay salary pop-up). */
export interface SalaryAdjustmentsInput {
  month: string;
  night: { nights: number; rate: number } | { amount: number } | null;
  bonus: { amount: number; note: string | null } | null;
  cut: { amount: number; note: string | null } | null;
}

export interface SalaryChange {
  id: string;
  /** Dhaka day it starts */
  date: string;
  salary: number;
  note: string | null;
}

export interface SalaryChangeInput {
  date: string;
  salary: number;
  note: string | null;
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
  /** salary for the month shown (the last change started by its end) */
  monthSalary: number;
  /** a raise started in the month shown */
  raised: boolean;
  bonus: number;
  night: number;
  cut: number;
  /** monthSalary + bonus + night − cut */
  total: number;
  adjustments: SalaryAdjustment[];
  /** oldest first; the first entry is the starting salary */
  history: SalaryChange[];
  advances: number;
  paid: number;
  /** total − advances − paid (never below zero) */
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
  /** switched off and not shown in the month */
  past: PayrollEmployee[];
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
