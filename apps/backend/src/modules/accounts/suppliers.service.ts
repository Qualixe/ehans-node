import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type {
  AdminUser,
  StockChoice,
  SupplierDetail,
  SupplierInput,
  SupplierPaymentInput,
  SupplierPurchaseInput,
  SupplierPurchaseRow,
  SupplierRow,
  SuppliersPage,
} from '@ehans/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CatalogCheckoutService } from '../catalog/catalog-checkout.service.js';
import { dateToDay, dayToDate, dhakaToday } from './accounts.service.js';

const purchaseInclude = {
  supplier: { select: { id: true, name: true } },
  items: true,
} as const satisfies Prisma.SupplierPurchaseInclude;
type PurchaseRow = Prisma.SupplierPurchaseGetPayload<{ include: typeof purchaseInclude }>;

const toPurchase = (p: PurchaseRow): SupplierPurchaseRow => ({
  id: p.id,
  supplier: p.supplier,
  date: dateToDay(p.occurredOn),
  items: p.items.map((i) => ({
    productId: i.productId,
    name: i.productName,
    quantity: i.quantity,
    unitCost: i.unitCost,
  })),
  total: p.total,
  paid: p.paid,
  note: p.note,
  stockAdded: p.stockAdded,
});

const blank = (v: string | null | undefined) => v?.trim() || null;

/**
 * Accounts → Suppliers (client's final demo pageSuppliers): who stock is bought from, purchases
 * (which add stock and can set the cost per item) and what is still owed. Money paid is an
 * Accounts expense ("Stock purchase", not profit-and-loss).
 */
@Injectable()
export class SuppliersService {
  private readonly logger = new Logger(SuppliersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogCheckoutService,
  ) {}

  stockChoices(): Promise<StockChoice[]> {
    return this.catalog.stockChoices();
  }

  async page(now = new Date()): Promise<SuppliersPage> {
    const monthStart = dayToDate(`${dhakaToday(now).slice(0, 8)}01`);
    const [suppliers, recent, monthBuys, monthPays] = await Promise.all([
      this.rows(),
      this.prisma.supplierPurchase.findMany({
        orderBy: [{ occurredOn: 'desc' }, { createdAt: 'desc' }],
        take: 30,
        include: purchaseInclude,
      }),
      this.prisma.supplierPurchase.findMany({
        where: { occurredOn: { gte: monthStart } },
        select: { total: true, paid: true },
      }),
      this.prisma.supplierPayment.aggregate({
        where: { occurredOn: { gte: monthStart } },
        _sum: { amount: true },
      }),
    ]);
    return {
      suppliers,
      purchases: recent.map(toPurchase),
      month: {
        bought: monthBuys.reduce((n, b) => n + b.total, 0),
        purchases: monthBuys.length,
        paid: monthBuys.reduce((n, b) => n + b.paid, 0) + (monthPays._sum.amount ?? 0),
      },
    };
  }

  async detail(id: string): Promise<SupplierDetail> {
    const row = (await this.rows(id))[0];
    if (!row) throw new NotFoundException('That supplier no longer exists.');
    const [purchases, payments] = await Promise.all([
      this.prisma.supplierPurchase.findMany({
        where: { supplierId: id },
        orderBy: [{ occurredOn: 'desc' }, { createdAt: 'desc' }],
        include: purchaseInclude,
      }),
      this.prisma.supplierPayment.findMany({
        where: { supplierId: id },
        orderBy: [{ occurredOn: 'desc' }, { createdAt: 'desc' }],
        include: { transaction: { select: { account: { select: { name: true } } } } },
      }),
    ]);
    return {
      ...row,
      purchases: purchases.map(toPurchase),
      payments: payments.map((p) => ({
        id: p.id,
        date: dateToDay(p.occurredOn),
        amount: p.amount,
        account: p.transaction.account.name,
        note: p.note,
      })),
    };
  }

  async create(input: SupplierInput): Promise<void> {
    await this.prisma.supplier.create({ data: this.data(input) });
  }

  async update(id: string, input: SupplierInput): Promise<void> {
    await this.find(id);
    await this.prisma.supplier.update({ where: { id }, data: this.data(input) });
  }

  async remove(id: string): Promise<void> {
    await this.find(id);
    const used = await this.prisma.supplierPurchase.count({ where: { supplierId: id } });
    const paid = await this.prisma.supplierPayment.count({ where: { supplierId: id } });
    if (used || paid)
      throw new ConflictException(
        'This supplier has purchases or payments, so it can’t be deleted.',
      );
    await this.prisma.supplier.delete({ where: { id } });
  }

  async purchase(input: SupplierPurchaseInput, admin: AdminUser): Promise<void> {
    await this.find(input.supplierId);
    const items = input.items.filter((i) => i.quantity > 0);
    if (!items.length)
      throw new BadRequestException(['Add at least one product with pieces and cost.']);
    const total = items.reduce((n, i) => n + i.quantity * i.unitCost, 0);
    const paid = Math.min(input.paid, total);
    if (paid > 0) await this.checkAccount(input.accountId);
    const names = await this.catalog.lineNames(items);
    const missing = items.find((i) => !names.has(`${i.productId}:${i.variantId ?? ''}`));
    if (missing) throw new BadRequestException(['A product in this purchase no longer exists.']);
    const supplier = await this.find(input.supplierId);

    await this.prisma.$transaction(async (tx) => {
      const transaction = paid
        ? await tx.accountTransaction.create({
            data: {
              type: 'EXPENSE',
              accountId: input.accountId!,
              amount: paid,
              category: 'stock',
              note: `${supplier.name} · ${items.length} product${items.length > 1 ? 's' : ''}${total > paid ? ` · ৳${total - paid} due` : ''}`.slice(
                0,
                300,
              ),
              occurredOn: dayToDate(input.date),
              createdById: admin.id,
              createdByName: admin.name,
            },
            select: { id: true },
          })
        : null;
      await tx.supplierPurchase.create({
        data: {
          supplierId: input.supplierId,
          occurredOn: dayToDate(input.date),
          total,
          paid,
          transactionId: transaction?.id ?? null,
          stockAdded: input.addStock,
          note: blank(input.note),
          createdByName: admin.name,
          items: {
            create: items.map((i) => ({
              productId: i.productId,
              variantId: i.variantId,
              productName: names.get(`${i.productId}:${i.variantId ?? ''}`)!.slice(0, 255),
              quantity: i.quantity,
              unitCost: i.unitCost,
            })),
          },
        },
      });
      await this.catalog.receive(tx, items, {
        addStock: input.addStock,
        updateCost: input.updateCost,
      });
    });
    this.logger.log('supplier purchase saved', {
      supplierId: input.supplierId,
      total,
      staffId: admin.id,
    });
  }

  /** Deletes a purchase and its Accounts entry. Stock already added stays (adjust it in Stock). */
  async removePurchase(id: string, admin: AdminUser): Promise<void> {
    const row = await this.prisma.supplierPurchase.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('That purchase no longer exists.');
    await this.prisma.$transaction(async (tx) => {
      await tx.supplierPurchase.delete({ where: { id } });
      if (row.transactionId)
        await tx.accountTransaction.delete({ where: { id: row.transactionId } });
    });
    this.logger.log('supplier purchase deleted', { purchaseId: id, staffId: admin.id });
  }

  async pay(supplierId: string, input: SupplierPaymentInput, admin: AdminUser): Promise<void> {
    const supplier = await this.find(supplierId);
    await this.checkAccount(input.accountId);
    const due = (await this.rows(supplierId))[0]?.due ?? 0;
    if (input.amount > due)
      throw new BadRequestException([`You owe ${supplier.name} only ৳${due}.`]);
    await this.prisma.$transaction(async (tx) => {
      const t = await tx.accountTransaction.create({
        data: {
          type: 'EXPENSE',
          accountId: input.accountId,
          amount: input.amount,
          category: 'stock',
          note: `Due paid · ${supplier.name}${input.note?.trim() ? ` · ${input.note.trim()}` : ''}`.slice(
            0,
            300,
          ),
          occurredOn: dayToDate(input.date),
          createdById: admin.id,
          createdByName: admin.name,
        },
        select: { id: true },
      });
      await tx.supplierPayment.create({
        data: {
          supplierId,
          occurredOn: dayToDate(input.date),
          amount: input.amount,
          transactionId: t.id,
          note: blank(input.note),
        },
      });
    });
  }

  async removePayment(id: string): Promise<void> {
    const row = await this.prisma.supplierPayment.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('That payment no longer exists.');
    await this.prisma.$transaction(async (tx) => {
      await tx.supplierPayment.delete({ where: { id } });
      await tx.accountTransaction.delete({ where: { id: row.transactionId } });
    });
  }

  private async rows(id?: string): Promise<SupplierRow[]> {
    const suppliers = await this.prisma.supplier.findMany({
      where: id ? { id } : undefined,
      orderBy: { name: 'asc' },
      include: {
        purchases: {
          select: {
            total: true,
            paid: true,
            occurredOn: true,
            items: { select: { productId: true } },
          },
        },
        payments: { select: { amount: true } },
      },
    });
    const productIds = [
      ...new Set(
        suppliers.flatMap((s) =>
          s.purchases.flatMap((p) =>
            p.items.map((i) => i.productId).filter((x): x is string => !!x),
          ),
        ),
      ),
    ];
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds } },
      select: {
        id: true,
        name: true,
        images: { orderBy: { position: 'asc' }, take: 1, select: { path: true } },
      },
    });
    return suppliers.map((s) => {
      const bought = s.purchases.reduce((n, p) => n + p.total, 0);
      const thisMonth = dhakaToday().slice(0, 7);
      const monthBought = s.purchases
        .filter((p) => dateToDay(p.occurredOn).startsWith(thisMonth))
        .reduce((n, p) => n + p.total, 0);
      const paid =
        s.purchases.reduce((n, p) => n + p.paid, 0) + s.payments.reduce((n, p) => n + p.amount, 0);
      const ids = [...new Set(s.purchases.flatMap((p) => p.items.map((i) => i.productId)))];
      const last = s.purchases.reduce<Date | null>(
        (m, p) => (!m || p.occurredOn > m ? p.occurredOn : m),
        null,
      );
      return {
        id: s.id,
        name: s.name,
        phone: s.phone,
        address: s.address,
        note: s.note,
        bought,
        monthBought,
        paid,
        due: Math.max(0, bought - paid),
        lastPurchase: last ? dateToDay(last) : null,
        products: products
          .filter((p) => ids.includes(p.id))
          .slice(0, 6)
          .map((p) => ({ id: p.id, name: p.name, image: p.images[0]?.path ?? null })),
      };
    });
  }

  private async find(id: string) {
    const row = await this.prisma.supplier.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('That supplier no longer exists.');
    return row;
  }

  private async checkAccount(id: string | null) {
    if (!id) throw new BadRequestException(['Choose the account it was paid from.']);
    const ok = await this.prisma.moneyAccount.count({ where: { id, isActive: true } });
    if (!ok) throw new BadRequestException(['Choose an account that is switched on.']);
  }

  private data(i: SupplierInput) {
    return {
      name: i.name.trim(),
      phone: blank(i.phone),
      address: blank(i.address),
      note: blank(i.note),
    };
  }
}
