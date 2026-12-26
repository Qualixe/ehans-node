import type { PanelOrderInput } from '@ehans/shared';
import { describe, expect, it, vi } from 'vitest';
import type { CatalogCheckoutService } from '../catalog/catalog-checkout.service.js';
import { OrderPanelService } from './order-panel.service.js';

type Line = { lineSubtotal: number; lineDiscount: number; unitPrice: number; quantity: number };
type Internals = {
  priceLines(items: PanelOrderInput['items']): Promise<Line[]>;
  totals(
    lines: Line[],
    input: PanelOrderInput,
  ): { subtotal: number; discount: number; total: number };
  itemData(l: Line & Record<string, unknown>): { lineTotal: number };
};

function setup() {
  // a belt at ৳890; the 2-piece bundle sells for ৳1,480 (৳300 off)
  const resolve = vi.fn(
    async (
      items: { productId: string; variantId: string | null; quantity: number }[],
      o: { bundles: boolean },
    ) =>
      items.map((i) => ({
        productId: i.productId,
        variantId: i.variantId,
        name: 'Belt',
        variantTitle: null,
        unitPrice: 890,
        quantity: i.quantity,
        lineSubtotal: 890 * i.quantity,
        lineDiscount: o.bundles && i.quantity === 2 ? 300 : 0,
      })),
  );
  const service = new OrderPanelService(
    {} as never,
    { resolve } as unknown as CatalogCheckoutService,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  ) as unknown as Internals;
  return { service, resolve };
}

const input = (items: PanelOrderInput['items'], discount = 0) =>
  ({ items, delivery: 80, discount, advance: 0 }) as PanelOrderInput;

describe('POS Bundle & Save', () => {
  it('prices a bundle line from the catalog and adds its discount to the order', async () => {
    const t = setup();
    const items = [{ productId: 'p1', unitPrice: 1, quantity: 2, bundle: true }];
    const lines = await t.service.priceLines(items);
    expect(t.resolve).toHaveBeenCalledWith(
      [{ productId: 'p1', variantId: null, quantity: 2 }],
      expect.objectContaining({ bundles: true }),
    );
    // the typed unit price is ignored for a bundle line
    expect(lines[0]).toMatchObject({ unitPrice: 890, lineSubtotal: 1780, lineDiscount: 300 });
    expect(t.service.totals(lines, input(items, 50))).toMatchObject({
      subtotal: 1780,
      discount: 350,
      total: 1780 + 80 - 350,
    });
    expect(t.service.itemData(lines[0]! as never).lineTotal).toBe(1480);
  });

  it('keeps plain lines at the typed price without a bundle discount', async () => {
    const t = setup();
    const items = [{ productId: 'p1', unitPrice: 700, quantity: 2 }];
    const lines = await t.service.priceLines(items);
    expect(t.resolve).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ bundles: false }),
    );
    expect(lines[0]).toMatchObject({ unitPrice: 700, lineSubtotal: 1400, lineDiscount: 0 });
    expect(t.service.totals(lines, input(items))).toMatchObject({ discount: 0, total: 1480 });
  });
});
