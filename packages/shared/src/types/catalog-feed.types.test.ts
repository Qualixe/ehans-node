import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCsvText } from './legacy-customers.types.ts';
import { htmlToPlainText, metaCatalogCsv, type CatalogFeedItem } from './catalog-feed.types.ts';

const item = (over: Partial<CatalogFeedItem> = {}): CatalogFeedItem => ({
  id: '0190a1b2-0000-7000-8000-000000000001',
  slug: 'mouse-trap',
  title: 'ইঁদুর ধরার মাউস ট্র্যাপ',
  description: 'Strong, reusable "trap"',
  price: 430,
  compareAtPrice: 650,
  inStock: true,
  images: ['/assets/live/products/ইঁদুর-1.webp', '/uploads/products/b.jpg'],
  brand: 'Ehans Mart',
  category: 'Home & Kitchen',
  ...over,
});

test('feed: header, one row per product with a picture, Meta column values', () => {
  const csv = metaCatalogCsv(
    [item(), item({ id: 'no-picture', images: [] })],
    'https://shop.example.com/',
  );
  const [header, row, ...rest] = parseCsvText(csv);
  assert.deepEqual(rest, []);
  const r = Object.fromEntries((header as string[]).map((h, i) => [h, (row as string[])[i]]));
  assert.equal(r.id, '0190a1b2-0000-7000-8000-000000000001');
  assert.equal(r.title, 'ইঁদুর ধরার মাউস ট্র্যাপ');
  assert.equal(r.description, 'Strong, reusable "trap"');
  assert.equal(r.availability, 'in stock');
  assert.equal(r.condition, 'new');
  assert.equal(r.price, '650.00 BDT');
  assert.equal(r.sale_price, '430.00 BDT');
  assert.equal(r.link, 'https://shop.example.com/products/mouse-trap');
  assert.equal(
    r.image_link,
    'https://shop.example.com/assets/live/products/%E0%A6%87%E0%A6%81%E0%A6%A6%E0%A7%81%E0%A6%B0-1.webp',
  );
  assert.equal(r.additional_image_link, 'https://shop.example.com/uploads/products/b.jpg');
  assert.equal(r.brand, 'Ehans Mart');
  assert.equal(r.product_type, 'Home & Kitchen');
});

test('feed: no sale without a higher crossed-out price; out of stock; empty description uses the title', () => {
  const csv = metaCatalogCsv(
    [
      item({
        compareAtPrice: 400,
        inStock: false,
        description: '',
        images: ['https://cdn.example.com/a b.jpg'],
      }),
    ],
    'https://shop.example.com',
  );
  const [header, row] = parseCsvText(csv);
  const r = Object.fromEntries((header as string[]).map((h, i) => [h, (row as string[])[i]]));
  assert.equal(r.price, '430.00 BDT');
  assert.equal(r.sale_price, '');
  assert.equal(r.availability, 'out of stock');
  assert.equal(r.description, 'ইঁদুর ধরার মাউস ট্র্যাপ');
  assert.equal(r.image_link, 'https://cdn.example.com/a%20b.jpg');
});

test('plain text: tags, scripts and entities', () => {
  assert.equal(
    htmlToPlainText(
      '<h2>Fits&nbsp;all</h2><p>Kids &amp; adults<br>&#2453;&#x995;</p><script>x()</script><ul><li>A</li><li>B</li></ul>',
    ),
    'Fits all Kids & adults কক A B',
  );
});
