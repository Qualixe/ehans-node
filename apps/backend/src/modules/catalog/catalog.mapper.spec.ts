import { bundleDiscount, bundleDisplay, bundleSurcharge, bundleTotal } from '@ehans/shared';
import { Prisma } from '../../generated/prisma/client.js';
import {
  discountPercent,
  type ProductCardRecord,
  type ProductDetailRecord,
  toProductCard,
  toProductDetail,
} from './catalog.mapper.js';

const category = { id: 'c1', slug: 'home-kitchen', name: 'Home & Kitchen', image: '/c.jpg' };

function cardRecord(overrides: Partial<ProductCardRecord> = {}): ProductCardRecord {
  return {
    id: 'p1',
    categoryId: 'c1',
    name: 'Beewax',
    slug: 'beewax',
    sku: 'EHM-1',
    brand: null,
    productType: null,
    tags: [],
    shortDescription: null,
    description: null,
    specifications: null,
    price: 290,
    compareAtPrice: 490,
    stock: 62,
    soldCount: 28,
    ratingAverage: new Prisma.Decimal(4.9),
    ratingCount: 66,
    isFeatured: true,
    buyWithTitle: null,
    upsellTitle: null,
    bundlesEnabled: true,
    variantPickerEnabled: true,
    isActive: true,
    metaTitle: null,
    metaDescription: null,
    isDraft: false,
    lowStockAlert: null,
    maxPerOrder: null,
    allowPreorder: false,
    faqs: null,
    faqSource: 'default',
    checkoutOfferId: null,
    checkoutOfferPercent: null,
    checkoutOfferNote: null,
    postOfferId: null,
    postOfferPercent: null,
    videoUrl: null,
    videos: null,
    focusKeyword: null,
    imageAlt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    images: [
      { path: '/1.jpg', alt: null },
      { path: '/2.jpg', alt: 'second' },
    ],
    category,
    options: [],
    bundles: [],
    variants: [],
    ...overrides,
  };
}

describe('catalog mapper', () => {
  it('computes rounded discount percentages only for real discounts', () => {
    expect(discountPercent(290, 490)).toBe(40);
    expect(discountPercent(120, 360)).toBe(66);
    expect(discountPercent(500, null)).toBeNull();
    expect(discountPercent(500, 500)).toBeNull();
    expect(discountPercent(500, 400)).toBeNull();
  });

  it('maps a product card', () => {
    const card = toProductCard(cardRecord());
    expect(card).toMatchObject({
      price: 290,
      discountPercent: 40,
      image: { url: '/1.jpg', alt: 'Beewax' },
      hoverImage: { url: '/2.jpg', alt: 'second' },
      ratingAverage: 4.9,
      inStock: true,
      hasVariants: false,
    });
  });

  it('flags out-of-stock and variant products', () => {
    const card = toProductCard(
      cardRecord({ stock: 0, options: [{ id: 'o1' }] as ProductCardRecord['options'] }),
    );
    expect(card.inStock).toBe(false);
    expect(card.hasVariants).toBe(true);
  });

  const bundle = (quantity: number, price: number, compareAtPrice: number | null = null) => ({
    id: `b${quantity}`,
    quantity,
    price,
    compareAtPrice,
    discountPercent: 0,
  });

  it('flags Bundle & Save products (unless bundles are switched off)', () => {
    const bundles = [bundle(2, 500)];
    expect(toProductCard(cardRecord()).hasBundles).toBe(false);
    expect(toProductCard(cardRecord({ bundles })).hasBundles).toBe(true);
    expect(toProductCard(cardRecord({ bundles, bundlesEnabled: false })).hasBundles).toBe(false);
    // a one-piece offer alone is not Bundle & Save on the card
    expect(toProductCard(cardRecord({ bundles: [bundle(1, 290)] })).hasBundles).toBe(false);
    expect(
      toProductCard(cardRecord({ bundles: [bundle(1, 290), bundle(2, 500)] })).hasBundles,
    ).toBe(true);
  });

  it('shows the first bundle (more than one piece) or the default variant on the card', () => {
    // no bundles, no options: the card keeps price / compareAtPrice
    expect(toProductCard(cardRecord()).cardPrice).toBeUndefined();
    // first offer is 3 pieces: its total and its own "was" price
    const three = toProductCard(cardRecord({ bundles: [bundle(3, 550, 870), bundle(6, 980)] }));
    expect(three).toMatchObject({ price: 290, cardPrice: 550, cardCompareAtPrice: 870 });
    // switched off: back to one piece
    expect(
      toProductCard(cardRecord({ bundles: [bundle(3, 550)], bundlesEnabled: false })).cardPrice,
    ).toBeUndefined();
    // first offer is one piece: the one-piece price (the variant's for products with options)
    expect(toProductCard(cardRecord({ bundles: [bundle(1, 290), bundle(2, 500)] })).cardPrice).toBe(
      undefined,
    );
    const options = [{ id: 'o1' }] as ProductCardRecord['options'];
    const variants = [
      { price: 300, compareAtPrice: 400, stock: 0 },
      { price: 320, compareAtPrice: 400, stock: 5 },
    ];
    expect(toProductCard(cardRecord({ options, variants }))).toMatchObject({
      price: 290,
      cardPrice: 320,
      cardCompareAtPrice: 400,
    });
    // the default variant costs the product's price: the card keeps price / compareAtPrice
    expect(
      toProductCard(
        cardRecord({ options, variants: [{ price: 290, compareAtPrice: null, stock: 3 }] }),
      ).cardPrice,
    ).toBeUndefined();
    // bundles are priced from that variant, as on the product page
    const priced = toProductCard(
      cardRecord({
        options,
        variants,
        bundles: [{ ...bundle(2, 0), price: null, discountPercent: 10 }],
      }),
    );
    expect(priced).toMatchObject({ cardPrice: 576, cardCompareAtPrice: 640 });
  });

  it('shows a one-piece offer priced other than one piece at its own price', () => {
    // "1 Pcs" offer at ৳300 on a ৳290 product: the card shows ৳300, as the product page
    expect(toProductCard(cardRecord({ bundles: [bundle(1, 300), bundle(2, 560)] }))).toMatchObject({
      cardPrice: 300,
      cardCompareAtPrice: null,
    });
  });

  it('sells a fixed-price bundle at its set price, above or below its pieces', () => {
    const above = { quantity: 3, price: 550, discountPercent: 0 };
    // 3 × ৳183 = ৳549: the bundle still costs ৳550 (৳1 more, never a negative discount)
    expect(bundleDiscount(183, 3, above)).toBe(0);
    expect(bundleSurcharge(183, 3, above)).toBe(1);
    expect(bundleTotal(183, 3, above)).toBe(550);
    expect(bundleTotal(183, 6, above)).toBe(1100);
    expect(bundleDisplay(183, { ...above, compareAtPrice: null }).total).toBe(550);
    // below: the discount as before, no surcharge
    const below = { quantity: 3, price: 999, discountPercent: 0 };
    expect(bundleSurcharge(400, 3, below)).toBe(0);
    expect(bundleTotal(400, 3, below)).toBe(999);
    // older percent bundles never add anything
    expect(bundleTotal(400, 3, { quantity: 3, price: null, discountPercent: 10 })).toBe(1080);
  });

  it('maps product detail with relations, specs and breadcrumbs', () => {
    const base = cardRecord();
    const related = cardRecord({ id: 'p2', slug: 'gloves', name: 'Gloves' });
    const detail = toProductDetail(
      {
        ...base,
        specifications: [{ label: 'Brand', value: 'Mintiml' }, { bogus: true }],
        images: [{ id: 'i1', path: '/1.jpg', alt: null }],
        category: { ...category, parent: null },
        options: [],
        variants: [],
        bundles: [
          {
            id: 'b',
            productId: 'p1',
            quantity: 2,
            title: 'Buy 2',
            discountPercent: 10,
            badge: null,
            freeDelivery: false,
            isDefault: true,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        ],
        relations: [
          {
            id: 'r1',
            productId: 'p1',
            relatedProductId: 'p2',
            type: 'BUY_WITH',
            position: 0,
            createdAt: new Date(),
            relatedProduct: related,
          },
          {
            id: 'r2',
            productId: 'p1',
            relatedProductId: 'p2',
            type: 'UPSELL',
            position: 0,
            createdAt: new Date(),
            relatedProduct: related,
          },
        ],
      } as unknown as ProductDetailRecord,
      [],
    );
    expect(detail.specifications).toEqual([
      { label: 'Brand', value: 'Mintiml' },
      { label: 'Category', value: 'Home & Kitchen' },
    ]);
    expect(detail.bundles).toEqual([
      {
        quantity: 2,
        title: 'Buy 2',
        discountPercent: 10,
        badge: null,
        freeDelivery: false,
        isDefault: true,
      },
    ]);
    expect(detail.buyWith.map((p) => p.slug)).toEqual(['gloves']);
    expect(detail.upsells.map((p) => p.slug)).toEqual(['gloves']);
    expect(detail.breadcrumbs.map((c) => c.slug)).toEqual(['home-kitchen']);
  });

  it('hides Bundle & Save when the admin switched it off', () => {
    const base = cardRecord();
    const related = cardRecord({ id: 'p2', slug: 'gloves', name: 'Gloves' });
    const detail = toProductDetail(
      {
        ...base,
        bundlesEnabled: false,
        specifications: [{ label: 'Brand', value: 'Mintiml' }, { bogus: true }],
        images: [{ id: 'i1', path: '/1.jpg', alt: null }],
        category: { ...category, parent: null },
        options: [],
        variants: [],
        bundles: [
          {
            id: 'b',
            productId: 'p1',
            quantity: 2,
            title: 'Buy 2',
            discountPercent: 10,
            badge: null,
            freeDelivery: false,
            isDefault: true,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        ],
        relations: [
          {
            id: 'r1',
            productId: 'p1',
            relatedProductId: 'p2',
            type: 'BUY_WITH',
            position: 0,
            createdAt: new Date(),
            relatedProduct: related,
          },
          {
            id: 'r2',
            productId: 'p1',
            relatedProductId: 'p2',
            type: 'UPSELL',
            position: 0,
            createdAt: new Date(),
            relatedProduct: related,
          },
        ],
      } as unknown as ProductDetailRecord,
      [],
    );
    expect(detail.bundles).toEqual([]);
  });
});

describe('variant dropdown switched off', () => {
  const variant = (id: string, stock: number) => ({
    id,
    title: id,
    price: 100,
    compareAtPrice: null,
    stock,
    image: null,
  });
  const detailWith = (variantPickerEnabled: boolean) => {
    const related = {
      ...cardRecord({ id: 'p2', slug: 'gloves', name: 'Gloves', variantPickerEnabled }),
      options: [{ id: 'o1' }],
      variants: [variant('sold-out', 0), variant('small', 5), variant('large', 5)],
    };
    return toProductDetail(
      {
        ...cardRecord({ variantPickerEnabled }),
        images: [],
        category: { ...category, parent: null },
        options: [],
        variants: [],
        bundles: [],
        relations: [
          {
            id: 'r1',
            productId: 'p1',
            relatedProductId: 'p2',
            type: 'BUY_WITH',
            position: 0,
            createdAt: new Date(),
            relatedProduct: related,
          },
        ],
      } as unknown as ProductDetailRecord,
      [],
    );
  };

  it('offers every variant of a cross-sell product when the dropdown is on', () => {
    const detail = detailWith(true);
    expect(detail.variantPickerEnabled).toBe(true);
    expect(detail.buyWith[0]!.variants.map((v) => v.id)).toEqual(['sold-out', 'small', 'large']);
  });

  it('offers only the first in-stock variant when the dropdown is off', () => {
    const detail = detailWith(false);
    expect(detail.variantPickerEnabled).toBe(false);
    expect(detail.buyWith[0]!.variants.map((v) => v.id)).toEqual(['small']);
  });
});
