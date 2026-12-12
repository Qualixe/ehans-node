import type { ExpenseCategory } from '@ehans/shared';
import type { DemoIconName } from '@/components/admin/demo-icon';

/** Icon and hint per expense category (the Accounts demo's AC_EXPM). */
export const EXPENSE_META: Record<ExpenseCategory, [DemoIconName, string]> = {
  ads: ['fb', 'Boost and ad budget'],
  salary: ['users', 'Staff salary and advances'],
  rent: ['grid', 'Office and store room'],
  packaging: ['box', 'Poly, tape, bubble wrap'],
  utilities: ['pulse', 'Internet, phone, electricity'],
  transport: ['pin', 'Rickshaw, CNG, van'],
  other: ['more', 'Anything else'],
  stock: ['box', 'Products bought to sell'],
  withdrawal: ['wallet', 'Taken by the owner'],
};
