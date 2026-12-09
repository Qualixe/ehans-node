'use client';

import { useSyncExternalStore } from 'react';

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
  /** Bundle line: the bundle's name, e.g. "Buy 3". */
  packTitle?: string;
}

/** Pieces a line orders (packs × pieces per pack). */
export function piecesOf(item: Pick<CartItem, 'qty' | 'pack'>): number {
  return item.qty * (item.pack ?? 1);
}

/** "Buy 3 · 3 pcs" under a bundle line's name, null for single pieces. */
export function packLabel(item: Pick<CartItem, 'pack' | 'packTitle'>): string | null {
  if (!item.pack) return null;
  const title = item.packTitle?.trim();
  return title ? `${title} · ${item.pack} pcs` : `Pack of ${item.pack}`;
}

/**
 * Checkout "Your order" text per product + variant ("Buy 3", "Buy 3 × 2"), from the cart's bundle
 * lines; keyed `productId:variantId` like the quote's lines.
 */
export function bundleLabels(items: CartItem[]): Record<string, string> {
  const out: Record<string, string[]> = {};
  for (const i of items) {
    if (!i.pack || !i.productId) continue;
    const name = i.packTitle?.trim() || `${i.pack} pcs`;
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
    (v.pack === undefined || (Number.isInteger(v.pack) && v.pack > 1))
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

export const cartActions = {
  add(item: Omit<CartItem, 'qty'>, qty = 1): void {
    const items = read().map((i) => ({ ...i }));
    const existing = items.find((i) => i.id === item.id);
    if (existing) existing.qty = Math.min(MAX_QTY, existing.qty + qty);
    else items.push({ ...item, qty: Math.min(MAX_QTY, qty) });
    write(items);
  },
  setQty(id: string, qty: number): void {
    write(
      read().map((i) =>
        i.id === id ? { ...i, qty: Math.min(MAX_QTY, Math.max(1, Math.floor(qty) || 1)) } : i,
      ),
    );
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
