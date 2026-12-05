import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import type { ProductBundleInputDto } from './dto/product-input.dto.js';
import { validatedBundles } from './product-form.service.js';

const bundle = (patch: Partial<ProductBundleInputDto> = {}): ProductBundleInputDto => ({
  title: '',
  quantity: 1,
  compareAtPrice: null,
  price: 350,
  cost: 160,
  badge: null,
  perPieceText: null,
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
});
