import { describe, expect, it, vi } from 'vitest';
import type { MetaPurchaseTrigger } from '@ehans/shared';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { MetaCapiService } from '../settings/meta-capi.service.js';
import { MetaPurchaseEvents } from './meta-purchase-events.js';

function setup(
  trigger: MetaPurchaseTrigger | null,
  opts: { claimed?: number; fail?: boolean } = {},
) {
  const updateMany = vi.fn().mockResolvedValue({ count: opts.claimed ?? 1 });
  const eventCreate = vi.fn().mockResolvedValue({});
  const prisma = {
    orderEvent: { create: eventCreate },
    order: {
      updateMany,
      findUnique: vi.fn().mockResolvedValue({
        id: 'o1',
        total: 1250,
        phone: '01712345678',
        email: 'a@example.com',
        ipAddress: '203.0.113.9',
      }),
    },
  } as unknown as PrismaService;
  const sendPurchase = opts.fail
    ? vi.fn().mockRejectedValue(new Error('refused'))
    : vi.fn().mockResolvedValue(undefined);
  const capi = {
    readyTrigger: vi.fn().mockResolvedValue(trigger),
    sendPurchase,
  } as unknown as MetaCapiService;
  return { events: new MetaPurchaseEvents(prisma, capi), sendPurchase, updateMany, eventCreate };
}

describe('MetaPurchaseEvents', () => {
  it('sends at order time when the timing is "placed"', async () => {
    const { events, sendPurchase } = setup('placed');
    await events.placed('EM-1001', { ip: '198.51.100.4' });
    expect(sendPurchase).toHaveBeenCalledWith(
      expect.objectContaining({ number: 'EM-1001', total: 1250, ip: '198.51.100.4' }),
    );
  });

  it('waits for the status when the timing is delayed', async () => {
    const { events, sendPurchase } = setup('confirmed');
    await events.placed('EM-1001');
    expect(sendPurchase).not.toHaveBeenCalled();
    await events.statusChanged('EM-1001', 'cancelled');
    expect(sendPurchase).not.toHaveBeenCalled();
    await events.statusChanged('EM-1001', 'confirmed');
    expect(sendPurchase).toHaveBeenCalledTimes(1);
  });

  it('writes the automatic send into the order history', async () => {
    const { events, eventCreate } = setup('confirmed');
    await events.statusChanged('EM-1001', 'confirmed');
    expect(eventCreate).toHaveBeenCalledWith({
      data: {
        orderId: 'o1',
        kind: 'tracking',
        text: 'Purchase sent to Facebook automatically (order Confirmed)',
      },
    });
  });

  it('counts a later status as confirmed (orders may skip "confirmed")', async () => {
    const { events, sendPurchase } = setup('confirmed');
    await events.statusChanged('EM-1001', 'ready');
    expect(sendPurchase).toHaveBeenCalledTimes(1);
  });

  it('"delivered" ignores confirmation and sends on delivery', async () => {
    const { events, sendPurchase } = setup('delivered');
    await events.statusChanged('EM-1001', 'confirmed');
    expect(sendPurchase).not.toHaveBeenCalled();
    await events.statusChanged('EM-1001', 'delivered');
    expect(sendPurchase).toHaveBeenCalledTimes(1);
  });

  it('sends nothing when the Conversions API is off', async () => {
    const { events, sendPurchase, updateMany } = setup(null);
    await events.statusChanged('EM-1001', 'delivered');
    expect(updateMany).not.toHaveBeenCalled();
    expect(sendPurchase).not.toHaveBeenCalled();
  });

  it('sends once per order: an order already claimed is skipped', async () => {
    const { events, sendPurchase } = setup('confirmed', { claimed: 0 });
    await events.statusChanged('EM-1001', 'confirmed');
    expect(sendPurchase).not.toHaveBeenCalled();
  });

  it('frees the order again when Meta refuses, so a later change can retry', async () => {
    const { events, updateMany } = setup('confirmed', { fail: true });
    await events.statusChanged('EM-1001', 'confirmed');
    expect(updateMany).toHaveBeenLastCalledWith({
      where: { number: 'EM-1001' },
      data: { metaPurchaseSentAt: null },
    });
  });
});

describe('MetaPurchaseEvents.sendByHand (orders table button)', () => {
  const actor = { id: 'staff-1', name: 'Rakib' };
  function handSetup(o: {
    ready?: boolean;
    status?: string;
    sentBefore?: boolean;
    fail?: boolean;
  }) {
    const updateMany = vi.fn().mockResolvedValue({ count: 1 });
    const create = vi.fn().mockResolvedValue({});
    const prisma = {
      order: {
        updateMany,
        findUnique: vi.fn().mockResolvedValue({
          id: 'o1',
          status: o.status ?? 'CONFIRMED',
          total: 900,
          phone: '01712345678',
          email: null,
          ipAddress: null,
          metaPurchaseSentAt: o.sentBefore ? new Date() : null,
        }),
      },
      orderEvent: { create },
      $transaction: vi.fn().mockResolvedValue([]),
    } as unknown as PrismaService;
    const capi = {
      readyTrigger: vi.fn().mockResolvedValue(o.ready === false ? null : 'confirmed'),
      sendPurchase: o.fail
        ? vi.fn().mockRejectedValue(new Error('Invalid token'))
        : vi.fn().mockResolvedValue(undefined),
    } as unknown as MetaCapiService;
    return { events: new MetaPurchaseEvents(prisma, capi), create, capi, updateMany };
  }

  it('sends and logs who sent it', async () => {
    const { events, create } = handSetup({});
    const r = await events.sendByHand('EM-1001', actor);
    expect(r.sentAt).toMatch(/^\d{4}-/);
    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        kind: 'tracking',
        text: 'Purchase sent to Facebook by Rakib',
      }),
    });
  });

  it('sends only once: refuses an order already sent, and a click that lost the race', async () => {
    const before = handSetup({ sentBefore: true });
    await expect(before.events.sendByHand('EM-1001', actor)).rejects.toThrow(/already sent/);
    expect(before.capi.sendPurchase).not.toHaveBeenCalled();
    const race = handSetup({});
    race.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(race.events.sendByHand('EM-1001', actor)).rejects.toThrow(/already sent/);
    expect(race.capi.sendPurchase).not.toHaveBeenCalled();
  });

  it('refuses while the Conversions API is off', async () => {
    const { events } = handSetup({ ready: false });
    await expect(events.sendByHand('EM-1001', actor)).rejects.toThrow(/Conversions API/);
  });

  it('refuses cancelled, returned and fake orders', async () => {
    const { events } = handSetup({ status: 'FAKE' });
    await expect(events.sendByHand('EM-1001', actor)).rejects.toThrow(/not sales/);
  });

  it('shows Meta’s reason when it refuses', async () => {
    const { events, create, updateMany } = handSetup({ fail: true });
    await expect(events.sendByHand('EM-1001', actor)).rejects.toThrow(/Invalid token/);
    expect(create).not.toHaveBeenCalled();
    // freed again, so it can be tried later
    expect(updateMany).toHaveBeenLastCalledWith({
      where: { id: 'o1' },
      data: { metaPurchaseSentAt: null },
    });
  });
});
