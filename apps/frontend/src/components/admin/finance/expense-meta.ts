import type { ExpenseCategory } from '@ehans/shared';
import type { DemoIconName } from '@/components/admin/demo-icon';

/** Icon and hint per expense category (the Accounts demo's AC_EXPM). */
export const EXPENSE_META: Record<ExpenseCategory, [DemoIconName, string]> = {
  ads: ['fb', 'Boost and ad budget'],
  marketing: ['mega', 'Influencer, promo, prints'],
  packaging: ['box', 'Poly, tape, bubble wrap'],
  accessories: ['tag', 'Small items for the office'],
  courier: ['truck', 'Delivery and return fees'],
  transport: ['pin', 'Rickshaw, CNG, van'],
  snacks: ['users', 'Tea, snacks, lunch'],
  mobile_bill: ['phone', 'SIM recharge, call pack'],
  wifi: ['globe', 'Office internet'],
  electricity: ['pulse', 'DESCO / meter bill'],
  rent: ['grid', 'Office and store room'],
  website: ['gear', 'Hosting, domain, fixes'],
  office_setup: ['image', 'Furniture, decoration'],
  refund: ['undo', 'Money back to a customer'],
  bank_charges: ['bank', 'Cash-out and transfer fees'],
  savings: ['wallet', 'Monthly DPS deposit'],
  other: ['more', 'Anything else'],
  utilities: ['pulse', 'Internet, phone, electricity'],
  salary: ['users', 'Staff salary and advances'],
  stock: ['box', 'Products bought to sell'],
  withdrawal: ['wallet', 'Taken by the owner'],
  loan_repay: ['undo', 'Money paid back'],
};
