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
  SalaryAdjustmentInput,
  SalaryAdjustmentKind,
  SalaryAdjustmentsInput,
  SalaryChangeInput,
} from '@ehans/shared';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  AccountsService,
  dateToDay,
  dayToDate,
  dhakaToday,
  isAccountsUpload,
} from './accounts.service.js';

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

  constructor(
    private readonly prisma: PrismaService,
    private readonly accounts: AccountsService,
  ) {}

  async month(month: string | undefined, now = new Date()): Promise<PayrollMonth> {
    const current = dhakaToday(now).slice(0, 7);
    const m = month ?? current;
    const monthEnd = `${m}-31`;
    const [employees, bills] = await Promise.all([
      this.prisma.employee.findMany({
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        include: {
          payments: {
            where: { month: m },
            orderBy: { occurredOn: 'asc' },
            include: { transaction: { select: { account: { select: { name: true } } } } },
          },
          adjustments: { where: { month: m }, orderBy: { createdAt: 'asc' } },
          changes: { orderBy: [{ effectiveOn: 'asc' }, { createdAt: 'asc' }] },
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
    const shown = (e: (typeof employees)[number]) =>
      (!e.joinedOn || dateToDay(e.joinedOn).slice(0, 7) <= m) &&
      (e.isActive || (e.leftOn && dateToDay(e.leftOn).slice(0, 7) >= m) || e.payments.length > 0);
    const rows = employees.map((e) => {
      const started = e.changes.filter((c) => dateToDay(c.effectiveOn) <= monthEnd);
      const monthSalary = started.length ? (started.at(-1)?.salary ?? e.salary) : e.salary;
      const raised = started.some((c) => dateToDay(c.effectiveOn).slice(0, 7) === m);
      const sum = (k: SalaryAdjustmentKind) =>
        e.adjustments.filter((a) => a.kind === k).reduce((n, a) => n + a.amount, 0);
      const bonus = sum('bonus');
      const night = sum('night');
      const cut = sum('cut');
      const total = Math.max(0, monthSalary + bonus + night - cut);
      const advances = e.payments
        .filter((p) => p.kind === 'advance')
        .reduce((n, p) => n + p.amount, 0);
      const paid = e.payments.filter((p) => p.kind === 'salary').reduce((n, p) => n + p.amount, 0);
      const start = e.joinedOn ?? e.createdAt;
      return {
        id: e.id,
        name: e.name,
        role: e.role,
        phone: e.phone,
        salary: e.salary,
        joinedOn: e.joinedOn ? dateToDay(e.joinedOn) : null,
        accountId: e.accountId,
        isActive: e.isActive,
        address: e.address,
        photo: e.photo,
        leftOn: e.leftOn ? dateToDay(e.leftOn) : null,
        leftReason: e.leftReason,
        nightRate: e.nightRate,
        monthSalary,
        raised,
        bonus,
        night,
        cut,
        total,
        adjustments: e.adjustments.map((a) => ({
          id: a.id,
          kind: a.kind as SalaryAdjustmentKind,
          amount: a.amount,
          nights: a.nights,
          rate: a.rate,
          note: a.note,
        })),
        history: [
          { id: 'start', date: dateToDay(start), salary: e.salary, note: null },
          ...e.changes.map((c) => ({
            id: c.id,
            date: dateToDay(c.effectiveOn),
            salary: c.salary,
            note: c.note,
          })),
        ],
        advances,
        paid,
        left: Math.max(0, total - advances - paid),
        over: Math.max(0, advances + paid - total),
        payments: e.payments.map((p) => ({
          id: p.id,
          kind: p.kind as 'salary' | 'advance',
          date: dateToDay(p.occurredOn),
          amount: p.amount,
          account: p.transaction.account.name,
          note: p.note,
        })),
      };
    });
    return {
      month: m,
      current,
      employees: rows.filter((_, i) => shown(employees[i]!)),
      past: rows.filter((r) => !r.isActive),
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
    const last = await this.prisma.employee.aggregate({ _max: { sortOrder: true } });
    await this.prisma.employee.create({
      data: { ...this.employeeData(input), sortOrder: (last._max.sortOrder ?? 0) + 1 },
    });
  }

  /** Salary list order (drag the dots). */
  async reorder(ids: string[]): Promise<void> {
    await this.prisma.$transaction(
      ids.map((id, i) =>
        this.prisma.employee.updateMany({ where: { id }, data: { sortOrder: i + 1 } }),
      ),
    );
  }

  // ---------------------------------------------------------------- raises

  async addSalaryChange(employeeId: string, input: SalaryChangeInput, admin: AdminUser) {
    await this.employee(employeeId);
    await this.prisma.salaryChange.create({
      data: {
        employeeId,
        effectiveOn: dayToDate(input.date),
        salary: input.salary,
        note: blank(input.note),
      },
    });
    this.logger.log('salary change saved', { employeeId, staffId: admin.id });
  }

  async removeSalaryChange(id: string): Promise<void> {
    await this.prisma.salaryChange.delete({ where: { id } }).catch(() => {
      throw new NotFoundException('That salary change no longer exists.');
    });
  }

  // ---------------------------------------------------------------- night shift, bonus, cut

  async addAdjustment(employeeId: string, input: SalaryAdjustmentInput, admin: AdminUser) {
    await this.employee(employeeId);
    await this.accounts.assertOpen(`${input.month}-01`);
    const night = input.kind === 'night' && input.nights && input.rate;
    if (input.kind !== 'night' && !input.note?.trim())
      throw new BadRequestException(['Write the reason.']);
    await this.prisma.salaryAdjustment.create({
      data: {
        employeeId,
        month: input.month,
        kind: input.kind,
        amount: night ? (input.nights ?? 0) * (input.rate ?? 0) : input.amount,
        nights: night ? input.nights : null,
        rate: night ? input.rate : null,
        note: blank(input.note),
      },
    });
    if (night)
      await this.prisma.employee.update({
        where: { id: employeeId },
        data: { nightRate: input.rate },
      });
    this.logger.log('salary adjustment saved', { employeeId, kind: input.kind, staffId: admin.id });
  }

  /** The Pay salary pop-up's night shift / bonus / cut box: replaces the month's ones. */
  async setAdjustments(employeeId: string, input: SalaryAdjustmentsInput, admin: AdminUser) {
    await this.employee(employeeId);
    await this.accounts.assertOpen(`${input.month}-01`);
    const rows: {
      kind: SalaryAdjustmentKind;
      amount: number;
      nights: number | null;
      rate: number | null;
      note: string | null;
    }[] = [];
    const n = input.night;
    if (n && 'nights' in n && n.nights > 0 && n.rate > 0)
      rows.push({
        kind: 'night',
        amount: n.nights * n.rate,
        nights: n.nights,
        rate: n.rate,
        note: null,
      });
    else if (n && 'amount' in n && n.amount > 0)
      rows.push({ kind: 'night', amount: n.amount, nights: null, rate: null, note: null });
    if (input.bonus && input.bonus.amount > 0)
      rows.push({
        kind: 'bonus',
        amount: input.bonus.amount,
        nights: null,
        rate: null,
        note: blank(input.bonus.note),
      });
    if (input.cut && input.cut.amount > 0)
      rows.push({
        kind: 'cut',
        amount: input.cut.amount,
        nights: null,
        rate: null,
        note: blank(input.cut.note),
      });
    await this.prisma.$transaction(async (tx) => {
      await tx.salaryAdjustment.deleteMany({ where: { employeeId, month: input.month } });
      if (rows.length)
        await tx.salaryAdjustment.createMany({
          data: rows.map((r) => ({ ...r, employeeId, month: input.month })),
        });
      const rate = rows.find((r) => r.rate)?.rate;
      if (rate) await tx.employee.update({ where: { id: employeeId }, data: { nightRate: rate } });
    });
    this.logger.log('salary adjustments saved', { employeeId, staffId: admin.id });
  }

  async removeAdjustment(id: string): Promise<void> {
    const row = await this.prisma.salaryAdjustment.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('That entry no longer exists.');
    await this.accounts.assertOpen(`${row.month}-01`);
    await this.prisma.salaryAdjustment.delete({ where: { id } });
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
    await this.accounts.assertOpen(input.date);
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
    await this.accounts.assertOpen(dateToDay(row.occurredOn));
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
    await this.accounts.assertOpen(input.date);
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
    await this.accounts.assertOpen(dateToDay(row.occurredOn));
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
    if (!isAccountsUpload(i.photo)) throw new BadRequestException(['Upload the photo again.']);
    return {
      name: i.name.trim(),
      role: blank(i.role),
      phone: blank(i.phone),
      salary: i.salary,
      joinedOn: i.joinedOn ? dayToDate(i.joinedOn) : null,
      accountId: i.accountId,
      isActive: i.isActive,
      // fields older clients (the admin app) don't send are left as they are
      ...(i.address !== undefined ? { address: blank(i.address) } : {}),
      ...(i.photo !== undefined ? { photo: i.photo || null } : {}),
      ...(i.nightRate !== undefined ? { nightRate: i.nightRate || null } : {}),
      ...(i.isActive
        ? { leftOn: null, leftReason: null }
        : i.leftOn !== undefined
          ? { leftOn: i.leftOn ? dayToDate(i.leftOn) : null, leftReason: blank(i.leftReason) }
          : {}),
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
