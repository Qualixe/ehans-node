'use client';

import { MAX_BUNDLE_PIECES } from '@ehans/shared';
import { useSyncExternalStore } from 'react';
import { limitMessage, showStoreToast } from '../store-toast';

/**
 * Browser cart, persisted in localStorage under the template's key so it is the
 * same on every page and tab. Server-side carts arrive with the checkout module.
 */
export interface CartItem {
  /** Line id: same product + variant + unit price = same line. */
  id: string;
  productId?: string;
  variantId?: string;
  title: string;
  img: string;
  /** Price in taka of one `qty`: a piece, or the whole pack for a bundle line. */
  price: number;
  url: string;
  /** Pieces, or packs for a bundle line. */
  qty: number;
  /** Bundle line: pieces in one pack (the order takes qty × pack pieces from stock). */
  pack?: number;
  /** The bundle's name, e.g. "Buy 3" (also on a one-piece bundle line, which has no `pack`). */
  packTitle?: string;
  /** Most pieces of this product + variant one order may hold (the product's `orderLimit`). */
  limit?: number;
}

/** Pieces a line orders (packs × pieces per pack). */
export function piecesOf(item: Pick<CartItem, 'qty' | 'pack'>): number {
  return item.qty * (item.pack ?? 1);
}

/**
 * Show the pieces next to a bundle's name ("Buy 3 · 3 pcs", "Buy 3 (3 পিস)") in the cart and the
 * checkouts. Hidden for now at the owner's request; a bundle without a name still shows its pieces.
 */
export const SHOW_BUNDLE_PIECES = false;

/** "Buy 3 · 3 pcs" under a bundle line's name, null for single pieces. */
export function packLabel(item: Pick<CartItem, 'pack' | 'packTitle'>): string | null {
  const title = item.packTitle?.trim();
  // a one-piece bundle ("1 Pcs বেল্ট"): just its name
  if (!item.pack) return title || null;
  if (!title) return `Pack of ${item.pack}`;
  return SHOW_BUNDLE_PIECES ? `${title} · ${item.pack} pcs` : title;
}

/**
 * A bundle's name with its pieces for the checkout ("Buy 3 (3 পিস)"); the name alone when it
 * already names a piece count ("2 Pcs বেবি ক্যাপ", also "12 Pcs …" sold as 4 packs of 3: the
 * shopper's count wins), just "3 পিস" without a name.
 */
export function bundlePiecesName(title: string | null | undefined, pieces: number): string {
  const t = title?.trim();
  if (!t) return `${pieces} পিস`;
  if (!SHOW_BUNDLE_PIECES) return t;
  const latin = t.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6));
  const says = /(^|[^0-9])[0-9]+\s*(pcs?|pieces?|পিস|টি|টা)/i.test(latin);
  return says ? t : `${t} (${pieces} পিস)`;
}

/**
 * Checkout "Your order" text per product + variant ("Buy 3 (3 পিস)", "Buy 3 (3 পিস) × 2"), from
 * the cart's bundle lines; keyed `productId:variantId` like the quote's lines.
 */
export function bundleLabels(items: CartItem[]): Record<string, string> {
  const out: Record<string, string[]> = {};
  for (const i of items) {
    const title = i.packTitle?.trim();
    if (!i.productId || (!i.pack && !title)) continue;
    const name = bundlePiecesName(title, i.pack ?? 1);
    (out[`${i.productId}:${i.variantId ?? ''}`] ??= []).push(
      i.qty > 1 ? `${name} × ${i.qty}` : name,
    );
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.join(', ')]));
}

/** Line id: same product + variant + price (+ pack size) = same line. */
export function cartLineId(
  productId: string,
  variantId: string | undefined,
  price: number,
  pack?: number,
): string {
  return `${productId}:${variantId ?? ''}:${price}${pack ? `:x${pack}` : ''}`;
}

const KEY = 'ehans-mart-cart';
const MAX_QTY = 99;
const EMPTY: CartItem[] = [];
const listeners = new Set<() => void>();
let cache: { raw: string | null; items: CartItem[] } = { raw: null, items: EMPTY };

function read(): CartItem[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    return EMPTY;
  }
  if (raw === cache.raw) return cache.items;
  let items: CartItem[] = EMPTY;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) items = parsed.filter(isCartItem);
  } catch {
    items = EMPTY;
  }
  cache = { raw, items };
  return items;
}

function isCartItem(value: unknown): value is CartItem {
  const v = value as Partial<CartItem>;
  return (
    typeof v?.id === 'string' &&
    typeof v.title === 'string' &&
    typeof v.price === 'number' &&
    typeof v.qty === 'number' &&
    (v.pack === undefined || (Number.isInteger(v.pack) && v.pack > 1)) &&
    (v.limit === undefined || (Number.isInteger(v.limit) && v.limit > 0))
  );
}

function write(items: CartItem[]): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    // storage full or blocked: keep the in-memory value
    cache = { raw: null, items };
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

/** Same product + variant (every line of it counts towards the product's limit). */
const sameItem = (a: CartItem, b: Pick<CartItem, 'id' | 'productId' | 'variantId'>) =>
  a.productId && b.productId
    ? a.productId === b.productId && (a.variantId ?? '') === (b.variantId ?? '')
    : a.id === b.id;

/**
 * Most packs (or pieces) `line` may hold next to the cart's other lines of the same product:
 * the product's limit, else the checkout's cap of 100 pieces per item.
 */
function packsAllowed(items: CartItem[], line: Omit<CartItem, 'qty'>): number {
  const limit = Math.min(line.limit ?? MAX_BUNDLE_PIECES, MAX_BUNDLE_PIECES);
  const others = items
    .filter((i) => i.id !== line.id && sameItem(i, line))
    .reduce((n, i) => n + piecesOf(i), 0);
  return Math.min(MAX_QTY, Math.floor((limit - others) / (line.pack ?? 1)));
}

/** The red pop-up when a line would go past the product's limit. */
function overLimit(line: Omit<CartItem, 'qty'>): void {
  const name = line.title.replace(/ \(.*\)$/, '');
  showStoreToast(limitMessage(name, Math.min(line.limit ?? MAX_BUNDLE_PIECES, MAX_BUNDLE_PIECES)));
}

export const cartActions = {
  /** Adds up to the product's limit (pop-up when it stops there); returns the packs added. */
  add(item: Omit<CartItem, 'qty'>, qty = 1): number {
    const items = read().map((i) => ({ ...i }));
    const existing = items.find((i) => i.id === item.id);
    const line = { ...item, limit: item.limit ?? existing?.limit };
    const have = existing?.qty ?? 0;
    const wanted = have + qty;
    const next = Math.min(wanted, Math.max(have, packsAllowed(items, line)));
    if (next < wanted) overLimit(line);
    if (next === have) return 0;
    if (existing) Object.assign(existing, line, { qty: next });
    else items.push({ ...line, qty: next });
    write(items);
    return next - have;
  },
  setQty(id: string, qty: number): void {
    const items = read();
    const line = items.find((i) => i.id === id);
    if (!line) return;
    const wanted = Math.max(1, Math.floor(qty) || 1);
    // fewer is always fine; more stops at the product's limit
    const next =
      wanted <= line.qty ? wanted : Math.min(wanted, Math.max(line.qty, packsAllowed(items, line)));
    if (next < wanted) overLimit(line);
    if (next !== line.qty) write(items.map((i) => (i.id === id ? { ...i, qty: next } : i)));
  },
  /** Brings lines saved above their product's limit (older carts) down to it, with the pop-up. */
  fitLimits(): void {
    let items = read();
    let over: CartItem | null = null;
    for (const line of items) {
      const allowed = Math.max(1, packsAllowed(items, line));
      if (line.qty <= allowed) continue;
      over = line;
      items = items.map((i) => (i.id === line.id ? { ...i, qty: allowed } : i));
    }
    if (!over) return;
    overLimit(over);
    write(items);
  },
  /** Puts the database ids on an old line (kept in place; merged into a matching line). */
  repair(id: string, ids: { productId: string; variantId?: string }): void {
    const items = read().map((i) => ({ ...i }));
    const line = items.find((i) => i.id === id);
    if (!line) return;
    const newId = cartLineId(ids.productId, ids.variantId, line.price, line.pack);
    const twin = items.find((i) => i.id === newId && i !== line);
    if (twin) {
      twin.qty = Math.min(MAX_QTY, twin.qty + line.qty);
      write(items.filter((i) => i !== line));
      return;
    }
    Object.assign(line, { id: newId, productId: ids.productId, variantId: ids.variantId });
    write(items);
  },
  remove(id: string): void {
    write(read().filter((i) => i.id !== id));
  },
  clear(): void {
    write([]);
  },
};

export function useCart() {
  const items = useSyncExternalStore(subscribe, read, () => EMPTY);
  const count = items.reduce((n, i) => n + i.qty, 0);
  const total = items.reduce((n, i) => n + i.price * i.qty, 0);
  return { items, count, total, ...cartActions };
}
