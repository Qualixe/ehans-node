import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  PRICE_NOTE_MAX,
  PRICE_NOTES_MAX,
  priceBookKey,
  type AdminUser,
  type SupplierDetail,
  type SupplierInput,
  type SupplierPaymentInput,
  type SupplierProduct,
  type SupplierPurchaseInput,
  type SupplierPurchaseRow,
  type SupplierRow,
  type SuppliersPage,
} from '@ehans/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CatalogCheckoutService } from '../catalog/catalog-checkout.service.js';
import {
  AccountsService,
  dateToDay,
  dayToDate,
  dhakaToday,
  isAccountsUpload,
} from './accounts.service.js';

const purchaseInclude = {
  supplier: { select: { id: true, name: true } },
  items: true,
  transaction: { select: { account: { select: { name: true } } } },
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
    total: i.lineTotal,
  })),
  total: p.total,
  paid: p.paid,
  account: p.transaction?.account.name ?? null,
  note: p.note,
  stockAdded: p.stockAdded,
});

const blank = (v: string | null | undefined) => v?.trim() || null;

/** price_notes JSON → { key: note }, ignoring anything that isn't text */
const readNotes = (v: Prisma.JsonValue | undefined): Record<string, string> =>
  v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(
        Object.entries(v).filter((e): e is [string, string] => typeof e[1] === 'string'),
      )
    : {};

/**
 * Accounts → Suppliers (client's Accounts demo acSuppliers): who products are bought from, the
 * products they supply, and purchases: any product names with optional pieces and a line total,
 * paid in full from one account, for the shop's own records (website stock is not changed).
 * The money is an Accounts expense ("Stock purchase", not profit-and-loss). Dues and supplier
 * payments of older purchases are still counted (the admin app pays them).
 */
@Injectable()
export class SuppliersService {
  private readonly logger = new Logger(SuppliersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogCheckoutService,
    private readonly accounts: AccountsService,
  ) {}

  products(): Promise<SupplierProduct[]> {
    return this.catalog.supplierProducts();
  }

  async page(now = new Date()): Promise<SuppliersPage> {
    const monthStart = dayToDate(`${dhakaToday(now).slice(0, 8)}01`);
    const [suppliers, recent, monthBuys, monthPays] = await Promise.all([
      this.rows(),
      this.prisma.supplierPurchase.findMany({
        orderBy: [{ occurredOn: 'desc' }, { createdAt: 'desc' }],
        take: 8,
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
    const [purchases, payments, notes] = await Promise.all([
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
      this.prisma.supplier.findUnique({ where: { id }, select: { priceNotes: true } }),
    ]);
    return {
      ...row,
      priceNotes: readNotes(notes?.priceNotes),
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

  /** Price book: the owner's note per product (empty notes are dropped); also the supplier note. */
  async setPriceNotes(
    id: string,
    notes: Record<string, unknown>,
    note?: string | null,
  ): Promise<void> {
    await this.find(id);
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(notes)) {
      if (typeof v !== 'string') throw new BadRequestException('Notes must be text.');
      const key = priceBookKey(k).slice(0, 255);
      const text = v.trim();
      if (!key || !text) continue;
      if (text.length > PRICE_NOTE_MAX)
        throw new BadRequestException(`Keep each note under ${PRICE_NOTE_MAX} characters.`);
      clean[key] = text;
    }
    if (Object.keys(clean).length > PRICE_NOTES_MAX)
      throw new BadRequestException(`At most ${PRICE_NOTES_MAX} notes per supplier.`);
    await this.prisma.supplier.update({
      where: { id },
      data: { priceNotes: clean, ...(note !== undefined ? { note: blank(note) } : {}) },
    });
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
    const supplier = await this.find(input.supplierId);
    await this.accounts.assertOpen(input.date);
    const items = input.items
      .map((i) => ({ name: i.name.trim().slice(0, 255), quantity: i.quantity, total: i.total }))
      .filter((i) => i.name && i.total > 0);
    if (!items.length) throw new BadRequestException(['Type a product name and its total price.']);
    const total = items.reduce((n, i) => n + i.total, 0);
    await this.checkAccount(input.accountId);
    // a name that matches a product keeps the product's own spelling and is linked to it
    const known = await this.catalog.productsByName(items.map((i) => i.name));
    const lines = items.map((i) => {
      const p = known.get(i.name.toLowerCase());
      return {
        productId: p?.id ?? null,
        productName: p?.name.slice(0, 255) ?? i.name,
        quantity: i.quantity,
        unitCost: i.quantity ? Math.round(i.total / i.quantity) : 0,
        lineTotal: i.total,
      };
    });
    const linked = [...new Set(lines.map((l) => l.productId).filter((x): x is string => !!x))];
    const note = blank(input.note);

    await this.prisma.$transaction(async (tx) => {
      const transaction = await tx.accountTransaction.create({
        data: {
          type: 'EXPENSE',
          accountId: input.accountId,
          amount: total,
          category: 'stock',
          note: `${supplier.name} · ${note ?? 'Paid at purchase'}`.slice(0, 300),
          occurredOn: dayToDate(input.date),
          createdById: admin.id,
          createdByName: admin.name,
        },
        select: { id: true },
      });
      await tx.supplierPurchase.create({
        data: {
          supplierId: input.supplierId,
          occurredOn: dayToDate(input.date),
          total,
          paid: total,
          transactionId: transaction.id,
          stockAdded: false,
          note,
          createdByName: admin.name,
          items: { create: lines },
        },
      });
      // products bought from them join the products they supply
      const add = linked.filter((id) => !supplier.productIds.includes(id));
      if (add.length)
        await tx.supplier.update({
          where: { id: supplier.id },
          data: { productIds: [...supplier.productIds, ...add] },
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
    await this.accounts.assertOpen(dateToDay(row.occurredOn));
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
    await this.accounts.assertOpen(input.date);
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
    await this.accounts.assertOpen(dateToDay(row.occurredOn));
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
        purchases: { select: { total: true, paid: true, occurredOn: true } },
        payments: { select: { amount: true } },
      },
    });
    const productIds = [...new Set(suppliers.flatMap((s) => s.productIds))];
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
        whatsapp: s.whatsapp,
        website: s.website,
        photo: s.photo,
        bought,
        monthBought,
        paid,
        due: Math.max(0, bought - paid),
        lastPurchase: last ? dateToDay(last) : null,
        productIds: s.productIds,
        products: s.productIds.flatMap((id) => {
          const p = products.find((x) => x.id === id);
          return p ? [{ id: p.id, name: p.name, image: p.images[0]?.path ?? null }] : [];
        }),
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
      ...(i.whatsapp !== undefined ? { whatsapp: blank(i.whatsapp) } : {}),
      ...(i.website !== undefined ? { website: blank(i.website) } : {}),
      ...(i.productIds !== undefined ? { productIds: [...new Set(i.productIds)] } : {}),
      ...(i.photo !== undefined
        ? {
            photo: (() => {
              if (!isAccountsUpload(i.photo))
                throw new BadRequestException(['Upload the photo again.']);
              return i.photo || null;
            })(),
          }
        : {}),
    };
  }
}
