import { HttpException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { PushService } from '../push/push.service.js';
import { ReviewsService } from './reviews.service.js';

function setup(product: { id: string } | null = { id: 'p1' }) {
  const create = vi.fn().mockResolvedValue({ id: 'r1' });
  const findMany = vi
    .fn()
    .mockResolvedValue([
      { id: 'r1', name: 'Rahim', rating: 5, title: null, body: 'Great', createdAt: new Date(0) },
    ]);
  const prisma = {
    product: {
      findFirst: vi.fn().mockResolvedValue(product),
      findUnique: vi
        .fn()
        .mockResolvedValue({ name: 'Magic Eraser', images: [{ path: '/uploads/p.jpg' }] }),
    },
    review: {
      groupBy: vi.fn().mockResolvedValue([
        { rating: 5, _count: { _all: 3 } },
        { rating: 2, _count: { _all: 1 } },
      ]),
      findMany,
      create,
    },
  } as unknown as PrismaService;
  const push = { review: vi.fn() };
  return {
    service: new ReviewsService(prisma, push as unknown as PushService),
    create,
    findMany,
    push,
  };
}

const input = { rating: 4, body: 'Works well', name: 'Karim', title: null, email: null };

describe('ReviewsService', () => {
  it('summarises approved reviews: average, count and 5→1 breakdown', async () => {
    const { service } = setup();
    const page = await service.list('comb', 'recent', 1);
    expect(page.summary).toEqual({ average: 4.3, count: 4, breakdown: [3, 0, 0, 1, 0] });
    expect(page.items[0]?.createdAt).toBe('1970-01-01T00:00:00.000Z');
    expect(page.totalPages).toBe(1);
  });

  it('sorts lowest first when asked', async () => {
    const { service, findMany } = setup();
    await service.list('comb', 'lowest', 2);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: [{ rating: 'asc' }, { createdAt: 'desc' }], skip: 5 }),
    );
  });

  it('saves a review as pending with the network address', async () => {
    const { service, create } = setup();
    await service.submit('comb', input, '203.0.113.5');
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ productId: 'p1', rating: 4, ipAddress: '203.0.113.5' }),
      }),
    );
  });

  it('allows 3 reviews per network per 10 minutes', async () => {
    const { service } = setup();
    for (let i = 0; i < 3; i++) await service.submit('comb', input, '203.0.113.9');
    await expect(service.submit('comb', input, '203.0.113.9')).rejects.toBeInstanceOf(
      HttpException,
    );
  });

  it('refuses unknown or hidden products', async () => {
    const { service } = setup(null);
    await expect(service.list('nope', 'recent', 1)).rejects.toBeInstanceOf(NotFoundException);
  });
});
