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
