import { describe, expect, it, vi } from 'vitest';
import type { PushService } from '../push/push.service.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { BkashService } from '../payments/bkash.service.js';
import type { GatewaysService } from '../payments/gateways.service.js';
import type { MetaPurchaseEvents } from './meta-purchase-events.js';
import type { SmsService } from '../sms/sms.service.js';
import type { OrderPanelService } from './order-panel.service.js';
import { OrderPaymentsService } from './order-payments.service.js';

/** An order waiting for its bKash payment, and the fakes around it. */
function setup(bkashReply: Record<string, unknown>) {
  const order = {
    id: 'o1',
    number: 'EH261201ABCDE',
    accessToken: 'secret-token',
    total: 1080,
    status: 'PENDING',
    customerName: 'Rina',
    phone: '01700000000',
    paymentStatus: 'pending' as string,
  };
  const updates: Record<string, unknown>[] = [];
  const prisma = {
    order: {
      findFirst: vi.fn(async () => order),
      findUnique: vi.fn(async () => ({ ...order })),
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { paymentStatus?: string };
          data: { paymentStatus: string };
        }) => {
          if (where.paymentStatus && where.paymentStatus !== order.paymentStatus)
            return { count: 0 };
          order.paymentStatus = data.paymentStatus;
          return { count: 1 };
        },
      ),
      update: vi.fn(({ data }: { data: Record<string, unknown> }) => {
        updates.push(data);
        Object.assign(order, data);
        return data;
      }),
    },
    orderEvent: { create: vi.fn((x: unknown) => x) },
    $transaction: vi.fn(async (ops: unknown[]) => Promise.all(ops)),
  };
  const api = {
    executePayment: vi.fn(async () => bkashReply),
    queryPayment: vi.fn(async () => bkashReply),
  };
  const bkash = { api: vi.fn(async () => api) };
  const panel = { cancelUnpaid: vi.fn(async () => true) };
  const sms = { orderEvent: vi.fn(async () => undefined) };
  const service = new OrderPaymentsService(
    prisma as unknown as PrismaService,
    bkash as unknown as BkashService,
    panel as unknown as OrderPanelService,
    sms as unknown as SmsService,
    {} as unknown as GatewaysService,
    { placed: vi.fn(), statusChanged: vi.fn() } as unknown as MetaPurchaseEvents,
    { orderPlaced: vi.fn() } as unknown as PushService,
  );
  return { service, order, updates, panel, sms, api };
}

describe('OrderPaymentsService.callback', () => {
  it('marks the order paid when bKash completes the full amount', async () => {
    const t = setup({
      transactionStatus: 'Completed',
      amount: '1080.00',
      trxID: 'TRX123',
      customerMsisdn: '01711111111',
    });
    const r = await t.service.callback('PAY1', 'success');
    expect(r).toEqual({
      paid: true,
      number: 'EH261201ABCDE',
      token: 'secret-token',
      message: null,
    });
    expect(t.updates.at(-1)).toMatchObject({
      paymentStatus: 'paid',
      paymentReference: 'TRX123',
      paymentAccount: '01711111111',
      advance: 1080, // nothing left to collect on delivery
    });
    expect(t.panel.cancelUnpaid).not.toHaveBeenCalled();
    expect(t.sms.orderEvent).toHaveBeenCalledWith(
      'placed',
      expect.objectContaining({ number: 'EH261201ABCDE' }),
    );
  });

  it('does not trust a wrong amount, and cancels the order', async () => {
    const t = setup({ transactionStatus: 'Completed', amount: '10.00', trxID: 'TRX9' });
    const r = await t.service.callback('PAY1', 'success');
    expect(r.paid).toBe(false);
    expect(t.order.paymentStatus).toBe('failed');
    expect(t.panel.cancelUnpaid).toHaveBeenCalledOnce();
  });

  it('a cancelled payment cancels the order without asking bKash', async () => {
    const t = setup({});
    const r = await t.service.callback('PAY1', 'cancel');
    expect(r).toMatchObject({ paid: false, number: null });
    expect(t.order.paymentStatus).toBe('cancelled');
    expect(t.api.executePayment).not.toHaveBeenCalled();
  });

  it('queries bKash when execute fails, then settles from the query', async () => {
    const t = setup({ transactionStatus: 'Completed', amount: '1080.00', trxID: 'TRX7' });
    t.api.executePayment.mockRejectedValueOnce(new Error('timeout'));
    expect((await t.service.callback('PAY1', 'success')).paid).toBe(true);
    expect(t.api.queryPayment).toHaveBeenCalledWith('PAY1');
  });

  it('a second callback cannot execute the payment again', async () => {
    const t = setup({ transactionStatus: 'Completed', amount: '1080.00', trxID: 'TRX1' });
    await t.service.callback('PAY1', 'success');
    t.api.executePayment.mockClear();
    const again = await t.service.callback('PAY1', 'success');
    expect(again.paid).toBe(true);
    expect(t.api.executePayment).not.toHaveBeenCalled();
  });
});

describe('OrderPaymentsService.confirmManual (Send Money)', () => {
  const staff = { id: 'a1', name: 'Mina' } as Parameters<OrderPaymentsService['confirmManual']>[2];
  const manualOrder = (t: ReturnType<typeof setup>) =>
    Object.assign(t.order, {
      paymentMethod: 'bkash_manual',
      paymentStatus: 'unverified',
      paymentReference: '9BX7K2M4QA',
      onlineAmount: 1080,
      advance: 0,
    });

  it('marks the TrxID received: paid, and the amount becomes the advance', async () => {
    const t = setup({});
    manualOrder(t);
    const r = await t.service.confirmManual('EH261201ABCDE', true, staff);
    expect(t.updates.at(-1)).toEqual({ paymentStatus: 'paid', advance: 1080 });
    expect(r.message).toContain('৳1080');
    expect(r.info.canConfirm).toBe(true);
  });

  it('marks it not received: failed, nothing paid in advance', async () => {
    const t = setup({});
    Object.assign(manualOrder(t), { advance: 1080 });
    await t.service.confirmManual('EH261201ABCDE', false, staff);
    expect(t.updates.at(-1)).toEqual({ paymentStatus: 'failed', advance: 0 });
  });

  it('refuses orders that were not paid by Send Money', async () => {
    const t = setup({});
    Object.assign(t.order, { paymentMethod: 'bkash' });
    await expect(t.service.confirmManual('EH261201ABCDE', true, staff)).rejects.toThrow();
    expect(t.updates).toHaveLength(0);
  });
});
