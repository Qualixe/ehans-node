/**
 * Product feed for Meta Commerce Manager (Facebook / Instagram catalog): `GET /catalog/feed`
 * returns these rows, the storefront serves them as CSV at /feeds/meta-catalog.csv and Meta reads
 * that URL on a schedule. `id` is the product id: the same value the pixel and the Conversions
 * API send as `content_ids`, so catalog ads can match views and purchases to products.
 */
export interface CatalogFeedItem {
  id: string;
  slug: string;
  title: string;
  /** Plain text (HTML already removed). */
  description: string;
  /** What the shopper pays for one piece, in taka. */
  price: number;
  /** The crossed-out price, when it is above `price`. */
  compareAtPrice: number | null;
  inStock: boolean;
  /** Image paths in gallery order (site-relative like `/uploads/…`, or full URLs). */
  images: string[];
  brand: string;
  /** The product's main collection, sent as `product_type`. */
  category: string;
}

/** Columns of the feed, in Meta's names. */
export const META_FEED_COLUMNS = [
  'id',
  'title',
  'description',
  'availability',
  'condition',
  'price',
  'sale_price',
  'link',
  'image_link',
  'additional_image_link',
  'brand',
  'product_type',
] as const;

/** Meta's limits: title 200 characters, description 9,999, up to 20 additional images. */
const TITLE_MAX = 200;
const DESCRIPTION_MAX = 5000;
const EXTRA_IMAGES_MAX = 10;

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

/** Rich-text HTML → one line of plain text (tags removed, entities decoded, spaces collapsed). */
export function htmlToPlainText(html: string): string {
  return html
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6]|tr)>|<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
      if (code[0] === '#') {
        const n =
          code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
        return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ' ';
      }
      return ENTITIES[code.toLowerCase()] ?? whole;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function cut(text: string, max: number): string {
  const chars = [...text];
  return chars.length <= max
    ? text
    : `${chars
        .slice(0, max - 1)
        .join('')
        .trimEnd()}…`;
}

/** A field as CSV: quoted when it holds a comma, quote or line break. */
function csvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

const money = (taka: number) => `${taka.toFixed(2)} BDT`;

/** Percent-encodes Bangla names and spaces in a path, without encoding an already encoded one twice. */
function encodePath(path: string): string {
  try {
    return encodeURI(decodeURI(path));
  } catch {
    return encodeURI(path);
  }
}

/** Site-relative paths become full URLs on `siteUrl`; full http(s) URLs stay as they are. */
function absolute(siteUrl: string, path: string): string {
  if (/^https?:\/\//i.test(path)) return encodePath(path);
  return `${siteUrl.replace(/\/+$/, '')}/${encodePath(path.replace(/^\/+/, ''))}`;
}

/**
 * The feed as CSV (UTF-8, header row first). Products without a picture are left out: Meta
 * refuses items without `image_link`. With a crossed-out price, `price` is the crossed-out one and
 * `sale_price` what the shopper pays (Meta shows the sale).
 */
export function metaCatalogCsv(items: CatalogFeedItem[], siteUrl: string): string {
  const rows = items
    .filter((item) => item.images.length > 0)
    .map((item) => {
      const onSale = item.compareAtPrice !== null && item.compareAtPrice > item.price;
      const [first, ...rest] = item.images.map((path) => absolute(siteUrl, path));
      const title = cut(item.title.trim(), TITLE_MAX);
      const values: Record<(typeof META_FEED_COLUMNS)[number], string> = {
        id: item.id,
        title,
        description: cut(item.description.trim() || title, DESCRIPTION_MAX),
        availability: item.inStock ? 'in stock' : 'out of stock',
        condition: 'new',
        price: money(onSale ? (item.compareAtPrice as number) : item.price),
        sale_price: onSale ? money(item.price) : '',
        link: absolute(siteUrl, `/products/${item.slug}`),
        image_link: first as string,
        additional_image_link: rest.slice(0, EXTRA_IMAGES_MAX).join(','),
        brand: item.brand,
        product_type: item.category,
      };
      return META_FEED_COLUMNS.map((column) => csvField(values[column])).join(',');
    });
  return [META_FEED_COLUMNS.join(','), ...rows].join('\n') + '\n';
}
