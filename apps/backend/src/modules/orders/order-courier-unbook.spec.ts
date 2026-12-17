import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { CourierService } from '../couriers/courier.service.js';
import { OrderCourierService } from './order-courier.service.js';
import type { OrderPanelService } from './order-panel.service.js';

const actor = { id: 'u1', name: 'Sabbir' } as never;

function setup(order: object | null) {
  const update = vi.fn((args: unknown) => args);
  const event = vi.fn((args: unknown) => args);
  const prisma = {
    order: { findUnique: vi.fn(async () => order), update },
    orderEvent: { create: event },
    $transaction: vi.fn(async (ops: unknown[]) => ops),
  };
  const service = new OrderCourierService(
    prisma as unknown as PrismaService,
    {} as CourierService,
    {} as OrderPanelService,
  );
  return { service, update, event };
}

describe('Remove courier booking', () => {
  it('clears the booking and puts a shipped order back to Ready for delivery', async () => {
    const t = setup({
      id: 'o1',
      status: 'SHIPPED',
      courier: 'Steadfast',
      consignmentId: '333200723',
    });
    await expect(t.service.unbook('EH1', actor)).resolves.toEqual({
      number: 'EH1',
      status: 'ready',
    });
    const data = (t.update.mock.calls[0]![0] as { data: Record<string, unknown> }).data;
    expect(data).toMatchObject({
      courier: null,
      courierService: null,
      consignmentId: null,
      trackingNumber: null,
      courierStatus: null,
      slipPrintedAt: null,
      status: 'READY',
    });
    expect((t.event.mock.calls[0]![0] as { data: { text: string } }).data.text).toBe(
      'Removed the Steadfast booking (CN 333200723) by Sabbir',
    );
  });

  it('keeps the status of an order that was not shipped', async () => {
    const t = setup({ id: 'o1', status: 'CONFIRMED', courier: 'Steadfast', consignmentId: '1' });
    await expect(t.service.unbook('EH1', actor)).resolves.toMatchObject({ status: 'confirmed' });
    expect(
      (t.update.mock.calls[0]![0] as { data: Record<string, unknown> }).data,
    ).not.toHaveProperty('status');
  });

  it('refuses delivered orders and orders without a booking', async () => {
    await expect(
      setup({
        id: 'o1',
        status: 'DELIVERED',
        courier: 'Steadfast',
        consignmentId: '1',
      }).service.unbook('EH1', actor),
    ).rejects.toThrow();
    await expect(
      setup({ id: 'o1', status: 'SHIPPED', courier: null, consignmentId: null }).service.unbook(
        'EH1',
        actor,
      ),
    ).rejects.toThrow();
  });
});
