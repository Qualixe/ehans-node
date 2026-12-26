import { describe, expect, it, vi } from 'vitest';
import { CatalogService } from './catalog.service.js';

const row = (over: Record<string, unknown> = {}) => ({
  id: 'p1',
  slug: 'mouse-trap',
  name: 'Mouse trap',
  brand: null,
  description: '<p>Strong &amp; reusable</p>',
  shortDescription: null,
  metaDescription: null,
  price: 430,
  compareAtPrice: 650,
  stock: 0,
  allowPreorder: false,
  images: [{ path: '/uploads/products/a.jpg' }],
  category: { name: 'Home' },
  ...over,
});

function service(rows: unknown[]) {
  const findMany = vi.fn().mockResolvedValue(rows);
  const prisma = { product: { findMany } };
  const settings = { store: vi.fn().mockResolvedValue({ name: 'Ehans Mart' }) };
  return { svc: new CatalogService(prisma as never, settings as never), findMany };
}

describe('CatalogService.feed', () => {
  it('lists shop-visible products only, with plain-text descriptions and the store as brand', async () => {
    const { svc, findMany } = service([
      row(),
      row({
        id: 'p2',
        brand: ' Acme ',
        description: '',
        shortDescription: 'Short one',
        stock: 0,
        allowPreorder: true,
      }),
    ]);
    const items = await svc.feed();
    expect(findMany.mock.calls[0]?.[0]).toMatchObject({ where: { isActive: true } });
    expect(items).toEqual([
      {
        id: 'p1',
        slug: 'mouse-trap',
        title: 'Mouse trap',
        description: 'Strong & reusable',
        price: 430,
        compareAtPrice: 650,
        inStock: false,
        images: ['/uploads/products/a.jpg'],
        brand: 'Ehans Mart',
        category: 'Home',
      },
      expect.objectContaining({ id: 'p2', description: 'Short one', inStock: true, brand: 'Acme' }),
    ]);
  });
});
