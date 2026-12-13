import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import type { ProductBundleInputDto } from './dto/product-input.dto.js';
import { quantityLimit } from '@ehans/shared';
import { validatedBundles } from './product-form.service.js';

const bundle = (patch: Partial<ProductBundleInputDto> = {}): ProductBundleInputDto => ({
  title: '',
  quantity: 1,
  compareAtPrice: null,
  price: 350,
  cost: 160,
  badge: null,
  perPieceText: null,
  image: null,
  freeDelivery: false,
  isDefault: false,
  ...patch,
});

describe('validatedBundles', () => {
  it('sorts by pieces and pre-selects the chosen bundle, else the first', () => {
    const out = validatedBundles({
      bundles: [bundle({ quantity: 3, price: 900, cost: 480, isDefault: true }), bundle()],
    });
    expect(out.map((b) => [b.quantity, b.isDefault])).toEqual([
      [1, false],
      [3, true],
    ]);
    expect(
      validatedBundles({ bundles: [bundle({ quantity: 2, price: 650, cost: 320 }), bundle()] })[0]!
        .isDefault,
    ).toBe(true);
  });

  it('refuses no bundles, the same pieces twice and a cost above the price', () => {
    expect(() => validatedBundles({ bundles: [] })).toThrow(BadRequestException);
    expect(() => validatedBundles({ bundles: [bundle(), bundle()] })).toThrow(BadRequestException);
    expect(() => validatedBundles({ bundles: [bundle({ cost: 350 })] })).toThrow(
      BadRequestException,
    );
  });

  it("allows bundles above 10 pieces, but not above the product's own max per order", () => {
    const big = bundle({ quantity: 12, price: 3600, cost: 1900 });
    expect(validatedBundles({ bundles: [bundle(), big] }).at(-1)!.quantity).toBe(12);
    expect(validatedBundles({ bundles: [big], maxPerOrder: 12 })).toHaveLength(1);
    expect(() => validatedBundles({ bundles: [big], maxPerOrder: 6 })).toThrow(BadRequestException);
  });
});

describe('quantityLimit', () => {
  it("is 10, raised to the biggest bundle, or the product's own max per order", () => {
    expect(quantityLimit(null, [])).toBe(10);
    expect(quantityLimit(null, [1, 2, 3])).toBe(10);
    expect(quantityLimit(null, [1, 12, 20])).toBe(20);
    expect(quantityLimit(4, [1, 2])).toBe(4);
    expect(quantityLimit(30, [])).toBe(30);
    expect(quantityLimit(null, [500])).toBe(100);
  });
});
