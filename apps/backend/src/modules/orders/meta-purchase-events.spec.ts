import { describe, expect, it, vi } from 'vitest';
import type { MetaPurchaseTrigger } from '@ehans/shared';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { MetaCapiService } from '../settings/meta-capi.service.js';
import { MetaPurchaseEvents } from './meta-purchase-events.js';

function setup(trigger: MetaPurchaseTrigger | null, opts: { claimed?: number; fail?: boolean } = {}) {
  const updateMany = vi.fn().mockResolvedValue({ count: opts.claimed ?? 1 });
  const prisma = {
    order: {
      updateMany,
      findUnique: vi.fn().mockResolvedValue({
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
  return { events: new MetaPurchaseEvents(prisma, capi), sendPurchase, updateMany };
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
