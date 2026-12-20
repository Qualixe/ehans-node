import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { CatalogCheckoutService } from './catalog-checkout.service.js';

const offerProduct = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  name: `Offer ${id}`,
  price: 500,
  stock: 10,
  shortDescription: null,
  description: null,
  images: [],
  options: [],
  variants: [{ id: `${id}-v`, title: 'Default', price: 500, stock: 10, image: null }],
  isActive: true,
  ...over,
});

function service(rows: unknown[]) {
  const findMany = vi.fn().mockResolvedValue(rows);
  const prisma = { product: { findMany } } as unknown as PrismaService;
  return { svc: new CatalogCheckoutService(prisma), findMany };
}

const at = (n: number) => new Date(n);

describe('CatalogCheckoutService.bumpOffer (product form → Checkout offer)', () => {
  it('shows the offer of the most expensive product in the cart', async () => {
    const { svc } = service([
      { price: 300, createdAt: at(1), checkoutOffer: offerProduct('cheap') },
      { price: 900, createdAt: at(2), checkoutOffer: offerProduct('dear') },
    ]);
    const offer = await svc.bumpOffer(['a', 'b']);
    expect(offer?.productId).toBe('dear');
    expect(offer?.price).toBeLessThan(500);
  });

  it('falls back to the next product when the top offer is hidden or sold out', async () => {
    const { svc } = service([
      { price: 900, createdAt: at(1), checkoutOffer: offerProduct('hidden', { isActive: false }) },
      {
        price: 800,
        createdAt: at(1),
        checkoutOffer: offerProduct('empty', { stock: 0, variants: [] }),
      },
      { price: 100, createdAt: at(1), checkoutOffer: offerProduct('ok') },
    ]);
    expect((await svc.bumpOffer(['a', 'b', 'c']))?.productId).toBe('ok');
  });

  it('never offers a product already in the cart', async () => {
    const { svc, findMany } = service([]);
    expect(await svc.bumpOffer(['a', 'b'])).toBeNull();
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: ['a', 'b'] }, checkoutOfferId: { not: null, notIn: ['a', 'b'] } },
      }),
    );
  });
});

describe('CatalogCheckoutService thank-you offer choices', () => {
  const product = {
    id: 'p',
    name: 'Socket cover',
    price: 400,
    stock: 0,
    bundlesEnabled: true,
    images: [{ path: '/uploads/products/p.webp' }],
    options: [{ id: 'o' }],
    variants: [
      { id: 'red', title: 'Red', price: 400, stock: 5, image: null },
      { id: 'blue', title: 'Blue', price: 500, stock: 2, image: null },
      { id: 'gone', title: 'Green', price: 400, stock: 0, image: null },
    ],
    bundles: [
      { quantity: 2, title: 'Buy 2', discountPercent: 0, price: 700 },
      { quantity: 3, title: 'Buy 3', discountPercent: 0, price: 999 },
    ],
  };
  const offer = {
    productId: 'p',
    variantId: 'red',
    name: 'Socket cover',
    variantTitle: 'Red',
    image: null,
    compareAt: 400,
    price: 200,
  };
  const svc = () =>
    new CatalogCheckoutService({
      product: { findFirst: vi.fn().mockResolvedValue(product) },
    } as unknown as PrismaService);

  it('lists in-stock variants and the packs the shelf can fill', async () => {
    const details = await svc().postOfferDetails(offer, 50, true);
    expect(details.variants.map((v) => v.id)).toEqual(['red', 'blue']);
    expect(details.packs.map((p) => p.quantity)).toEqual([2, 3]);
    expect(details.percent).toBe(50);
    expect((await svc().postOfferDetails(offer, 50, false)).packs).toEqual([]);
  });

  it("names the 1-piece choice after the product's one-piece bundle", async () => {
    expect((await svc().postOfferDetails(offer, 50, true)).singleTitle).toBeNull();
    product.bundles.unshift({
      quantity: 1,
      title: '1 Set (5 Pcs)',
      discountPercent: 0,
      price: 400,
    });
    try {
      expect((await svc().postOfferDetails(offer, 50, true)).singleTitle).toBe('1 Set (5 Pcs)');
      expect((await svc().postOfferDetails(offer, 50, false)).singleTitle).toBeNull();
    } finally {
      product.bundles.shift();
    }
  });

  it('prices the chosen variant and pack at the percent off', async () => {
    const one = await svc().postOfferLine(offer, { variantId: 'blue' }, 50, true);
    expect([one.variantId, one.quantity, one.lineSubtotal]).toEqual(['blue', 1, 250]);
    // Buy 3 for ৳999, 50% off → ৳167 a piece
    const pack = await svc().postOfferLine(offer, { quantity: 3 }, 50, true);
    expect([pack.unitPrice, pack.quantity, pack.lineSubtotal]).toEqual([167, 3, 501]);
  });

  it('refuses packs that are off, not offered or bigger than the stock', async () => {
    await expect(svc().postOfferLine(offer, { quantity: 3 }, 50, false)).rejects.toThrow();
    await expect(svc().postOfferLine(offer, { quantity: 4 }, 50, true)).rejects.toThrow();
    await expect(
      svc().postOfferLine(offer, { variantId: 'blue', quantity: 3 }, 50, true),
    ).rejects.toThrow();
    await expect(svc().postOfferLine(offer, { variantId: 'other' }, 50, true)).rejects.toThrow();
  });
});

describe('CatalogCheckoutService order bump percent and pick', () => {
  it("prices the bump at the product's Checkout offer discount (empty = 20%)", async () => {
    const def = service([{ price: 900, createdAt: at(1), checkoutOffer: offerProduct('x') }]);
    const d = await def.svc.bumpOffer(['a']);
    expect([d?.price, d?.percent]).toEqual([400, 20]);

    const own = service([
      {
        price: 900,
        createdAt: at(1),
        checkoutOfferPercent: 50,
        checkoutOffer: offerProduct('x'),
      },
    ]);
    const o = await own.svc.bumpOffer(['a']);
    expect([o?.price, o?.percent]).toEqual([250, 50]);
  });

  it("sends the product's own text under the offer (none = the store's)", async () => {
    const own = service([
      {
        price: 900,
        createdAt: at(1),
        checkoutOfferNote: 'একসাথে নিলে সুবিধা',
        checkoutOffer: offerProduct('x'),
      },
    ]);
    expect((await own.svc.bumpOffer(['a']))?.note).toBe('একসাথে নিলে সুবিধা');
    const none = service([
      { price: 900, createdAt: at(1), checkoutOfferNote: null, checkoutOffer: offerProduct('x') },
    ]);
    expect((await none.svc.bumpOffer(['a']))?.note).toBeNull();
  });

  it("keeps the thank-you offer's own pricing when it passes one", async () => {
    const { svc } = service([
      { price: 900, createdAt: at(1), checkoutOfferPercent: 50, checkoutOffer: offerProduct('x') },
    ]);
    const offer = await svc.bumpOffer(['a'], (p) => p - 100);
    expect(offer?.price).toBe(400);
    expect(offer?.percent).toBeUndefined();
  });

  it('adds the default pick as before and checks a picked pack again', async () => {
    const product = {
      id: 'p',
      name: 'Corner guard',
      price: 420,
      compareAtPrice: null,
      stock: 10,
      bundlesEnabled: true,
      images: [],
      options: [],
      variants: [],
      bundles: [
        { quantity: 3, title: '3 Pcs', discountPercent: 0, price: 1000, compareAtPrice: null },
      ],
    };
    const svc = new CatalogCheckoutService({
      product: { findFirst: vi.fn().mockResolvedValue(product) },
    } as unknown as PrismaService);
    const offer = {
      productId: 'p',
      variantId: null,
      name: 'Corner guard',
      variantTitle: null,
      image: null,
      compareAt: 420,
      price: 340,
      percent: 20,
    };
    const one = await svc.bumpChoiceLine(offer, null);
    expect([one.quantity, one.lineSubtotal]).toEqual([1, 340]);
    // 3 Pcs for ৳1000, 20% off → ৳267 a piece
    const pack = await svc.bumpChoiceLine(offer, { quantity: 3 });
    expect([pack.unitPrice, pack.quantity, pack.lineSubtotal]).toEqual([267, 3, 801]);
    await expect(svc.bumpChoiceLine(offer, { quantity: 6 })).rejects.toThrow();
  });
});

describe('CatalogCheckoutService.postOfferChoices (product form → Thank-you offer)', () => {
  it("lists the ordered products' own thank-you offers, most expensive first", async () => {
    const { svc, findMany } = service([
      { price: 300, createdAt: at(1), postOfferId: 'cheap-offer', postOfferPercent: null },
      { price: 900, createdAt: at(2), postOfferId: 'dear-offer', postOfferPercent: 40 },
    ]);
    expect(await svc.postOfferChoices(['a', 'b'])).toEqual([
      { productId: 'dear-offer', percent: 40 },
      { productId: 'cheap-offer', percent: null },
    ]);
    // never one of the ordered products themselves
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: ['a', 'b'] }, postOfferId: { not: null, notIn: ['a', 'b'] } },
      }),
    );
  });

  it('asks nothing for an empty order', async () => {
    const { svc, findMany } = service([]);
    expect(await svc.postOfferChoices([])).toEqual([]);
    expect(findMany).not.toHaveBeenCalled();
  });
});
