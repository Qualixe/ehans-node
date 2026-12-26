import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { LegacyCustomersService } from './legacy-customers.service.js';

const at = (day: number) => new Date(Date.UTC(2026, 11, day));

function setup() {
  const prisma = {
    legacyCustomer: {
      findMany: vi.fn(async () => [{ phone: '01711111111', ordersCount: 2 }]),
    },
    // this site's orders that count (the query leaves out cancelled and fake ones)
    order: {
      findMany: vi.fn(async () => [
        { id: 'a', phone: '01711111111', createdAt: at(1) },
        { id: 'b', phone: '01711111111', createdAt: at(5) },
        { id: 'c', phone: '01822222222', createdAt: at(3) },
      ]),
    },
  };
  return { prisma, service: new LegacyCustomersService(prisma as unknown as PrismaService) };
}

describe('New / Returning badge', () => {
  it('counts only orders placed before each order, plus the old website', async () => {
    const t = setup();
    const h = await t.service.histories([
      { id: 'b', phone: '01711111111', createdAt: at(5) },
      { id: 'a', phone: '01711111111', createdAt: at(1) },
      { id: 'c', phone: '01822222222', createdAt: at(3) },
    ]);
    expect(h.get('b')).toEqual({ here: 1, oldSite: 2 });
    expect(h.get('a')).toEqual({ here: 0, oldSite: 2 });
    // first order here, never on the old site: new customer
    expect(h.get('c')).toEqual({ here: 0, oldSite: 0 });
    expect(t.prisma.order.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: { notIn: ['CANCELLED', 'FAKE'] },
        }) as unknown,
      }),
    );
  });

  it('asks the database nothing for an empty page', async () => {
    const t = setup();
    expect((await t.service.histories([])).size).toBe(0);
    expect(t.prisma.order.findMany).not.toHaveBeenCalled();
  });
});
