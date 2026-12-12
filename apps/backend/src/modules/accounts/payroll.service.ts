import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type {
  AdminUser,
  BillInput,
  BillKind,
  BillPaymentInput,
  EmployeeInput,
  PayrollMonth,
  PayrollPaymentInput,
} from '@ehans/shared';
import { PrismaService } from '../../prisma/prisma.service.js';
import { dateToDay, dayToDate, dhakaToday } from './accounts.service.js';

/** The Accounts category each bill kind is booked under. */
const BILL_CATEGORY: Record<BillKind, string> = {
  rent: 'rent',
  utility: 'utilities',
  other: 'other',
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
const monthLabel = (m: string) => `${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;
const blank = (v: string | null | undefined) => v?.trim() || null;

/**
 * Accounts → Salary & bills (client's final demo pageSalary): the monthly salary sheet
 * (advances are cut from the same month's salary) and monthly bills. Every payment is an Accounts
 * expense (Salaries / Rent / Utilities / Other), so profit and balances include it.
 */
@Injectable()
export class PayrollService {
  private readonly logger = new Logger(PayrollService.name);

  constructor(private readonly prisma: PrismaService) {}

  async month(month: string | undefined, now = new Date()): Promise<PayrollMonth> {
    const current = dhakaToday(now).slice(0, 7);
    const m = month ?? current;
    const [employees, bills] = await Promise.all([
      this.prisma.employee.findMany({
        orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
        include: {
          payments: {
            where: { month: m },
            orderBy: { occurredOn: 'asc' },
            include: { transaction: { select: { account: { select: { name: true } } } } },
          },
        },
      }),
      this.prisma.bill.findMany({
        orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
        include: {
          payments: {
            where: { month: m },
            orderBy: { occurredOn: 'asc' },
            include: { transaction: { select: { account: { select: { name: true } } } } },
          },
        },
      }),
    ]);
    return {
      month: m,
      current,
      employees: employees
        .filter((e) => e.isActive || e.payments.length)
        .map((e) => {
          const advances = e.payments
            .filter((p) => p.kind === 'advance')
            .reduce((n, p) => n + p.amount, 0);
          const paid = e.payments
            .filter((p) => p.kind === 'salary')
            .reduce((n, p) => n + p.amount, 0);
          return {
            id: e.id,
            name: e.name,
            role: e.role,
            phone: e.phone,
            salary: e.salary,
            joinedOn: e.joinedOn ? dateToDay(e.joinedOn) : null,
            accountId: e.accountId,
            isActive: e.isActive,
            advances,
            paid,
            left: Math.max(0, e.salary - advances - paid),
            over: Math.max(0, advances + paid - e.salary),
            payments: e.payments.map((p) => ({
              id: p.id,
              kind: p.kind as 'salary' | 'advance',
              date: dateToDay(p.occurredOn),
              amount: p.amount,
              account: p.transaction.account.name,
              note: p.note,
            })),
          };
        }),
      bills: bills
        .filter((b) => b.isActive || b.payments.length)
        .map((b) => ({
          id: b.id,
          name: b.name,
          kind: b.kind as BillKind,
          amount: b.amount,
          dueDay: b.dueDay,
          isActive: b.isActive,
          paid: b.payments.reduce((n, p) => n + p.amount, 0),
          payments: b.payments.map((p) => ({
            id: p.id,
            date: dateToDay(p.occurredOn),
            amount: p.amount,
            account: p.transaction.account.name,
            note: p.note,
          })),
        })),
    };
  }

  // ---------------------------------------------------------------- employees

  async createEmployee(input: EmployeeInput): Promise<void> {
    await this.prisma.employee.create({ data: this.employeeData(input) });
  }

  async updateEmployee(id: string, input: EmployeeInput): Promise<void> {
    await this.employee(id);
    await this.prisma.employee.update({ where: { id }, data: this.employeeData(input) });
  }

  async removeEmployee(id: string): Promise<void> {
    await this.employee(id);
    if (await this.prisma.salaryPayment.count({ where: { employeeId: id } }))
      throw new ConflictException(
        'This person has payments, so switch them off instead of deleting.',
      );
    await this.prisma.employee.delete({ where: { id } });
  }

  async pay(employeeId: string, input: PayrollPaymentInput, admin: AdminUser): Promise<void> {
    const e = await this.employee(employeeId);
    await this.checkAccount(input.accountId);
    await this.prisma.$transaction(async (tx) => {
      const t = await tx.accountTransaction.create({
        data: {
          type: 'EXPENSE',
          accountId: input.accountId,
          amount: input.amount,
          category: 'salary',
          note: `${input.kind === 'advance' ? 'Advance' : 'Salary'} · ${e.name} · ${monthLabel(input.month)}${input.note?.trim() ? ` · ${input.note.trim()}` : ''}`.slice(
            0,
            300,
          ),
          occurredOn: dayToDate(input.date),
          createdById: admin.id,
          createdByName: admin.name,
        },
        select: { id: true },
      });
      await tx.salaryPayment.create({
        data: {
          employeeId,
          month: input.month,
          kind: input.kind,
          amount: input.amount,
          occurredOn: dayToDate(input.date),
          transactionId: t.id,
          note: blank(input.note),
        },
      });
    });
    this.logger.log('salary payment saved', { employeeId, kind: input.kind, staffId: admin.id });
  }

  async removePayment(id: string): Promise<void> {
    const row = await this.prisma.salaryPayment.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('That payment no longer exists.');
    await this.prisma.$transaction(async (tx) => {
      await tx.salaryPayment.delete({ where: { id } });
      await tx.accountTransaction.delete({ where: { id: row.transactionId } });
    });
  }

  // ---------------------------------------------------------------- bills

  async createBill(input: BillInput): Promise<void> {
    await this.prisma.bill.create({ data: this.billData(input) });
  }

  async updateBill(id: string, input: BillInput): Promise<void> {
    await this.bill(id);
    await this.prisma.bill.update({ where: { id }, data: this.billData(input) });
  }

  async removeBill(id: string): Promise<void> {
    await this.bill(id);
    if (await this.prisma.billPayment.count({ where: { billId: id } }))
      throw new ConflictException('This bill has payments, so switch it off instead of deleting.');
    await this.prisma.bill.delete({ where: { id } });
  }

  async payBill(billId: string, input: BillPaymentInput, admin: AdminUser): Promise<void> {
    const b = await this.bill(billId);
    await this.checkAccount(input.accountId);
    await this.prisma.$transaction(async (tx) => {
      const t = await tx.accountTransaction.create({
        data: {
          type: 'EXPENSE',
          accountId: input.accountId,
          amount: input.amount,
          category: BILL_CATEGORY[b.kind as BillKind] ?? 'other',
          note: `${b.name} · ${monthLabel(input.month)}${input.note?.trim() ? ` · ${input.note.trim()}` : ''}`.slice(
            0,
            300,
          ),
          occurredOn: dayToDate(input.date),
          createdById: admin.id,
          createdByName: admin.name,
        },
        select: { id: true },
      });
      await tx.billPayment.create({
        data: {
          billId,
          month: input.month,
          amount: input.amount,
          occurredOn: dayToDate(input.date),
          transactionId: t.id,
          note: blank(input.note),
        },
      });
    });
  }

  async removeBillPayment(id: string): Promise<void> {
    const row = await this.prisma.billPayment.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('That payment no longer exists.');
    await this.prisma.$transaction(async (tx) => {
      await tx.billPayment.delete({ where: { id } });
      await tx.accountTransaction.delete({ where: { id: row.transactionId } });
    });
  }

  // ---------------------------------------------------------------- helpers

  private async employee(id: string) {
    const row = await this.prisma.employee.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('That employee no longer exists.');
    return row;
  }

  private async bill(id: string) {
    const row = await this.prisma.bill.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('That bill no longer exists.');
    return row;
  }

  private async checkAccount(id: string) {
    const ok = await this.prisma.moneyAccount.count({ where: { id, isActive: true } });
    if (!ok) throw new BadRequestException(['Choose an account that is switched on.']);
  }

  private employeeData(i: EmployeeInput) {
    return {
      name: i.name.trim(),
      role: blank(i.role),
      phone: blank(i.phone),
      salary: i.salary,
      joinedOn: i.joinedOn ? dayToDate(i.joinedOn) : null,
      accountId: i.accountId,
      isActive: i.isActive,
    };
  }

  private billData(i: BillInput) {
    return {
      name: i.name.trim(),
      kind: i.kind,
      amount: i.amount,
      dueDay: i.dueDay ?? 1,
      isActive: i.isActive,
    };
  }
}
