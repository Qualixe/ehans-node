'use client';

import type { ProductCard } from '@ehans/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { getPublicEnv } from '@/lib/env';
import { formatPrice, productUrl } from '@/lib/format';
import { DhSearchIcon } from './header-icons';

const MAX_RESULTS = 6;
const HINTS = ['Search For Kitchen Tools', 'Search For Home Decoration', 'Search For Baby Product'];

/**
 * Demo header search: an inline field with a suggestion list (up to 6 products, then
 * "See all N results"); Enter opens the collection page filtered by the words.
 */
export function HeaderSearch({
  placeholder,
  rotate = false,
  autoFocus = false,
  onDone,
}: {
  placeholder: string;
  /** cycle the placeholder through HINTS every 3 s (the desktop field) */
  rotate?: boolean;
  autoFocus?: boolean;
  /** called after a search or a pick (the phone search row closes) */
  onDone?: () => void;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [hint, setHint] = useState(0);
  const [focus, setFocus] = useState(-1);
  const [fetched, setFetched] = useState<{ query: string; items: ProductCard[]; total: number }>({
    query: '',
    items: [],
    total: 0,
  });

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    if (!rotate) return;
    const id = window.setInterval(() => {
      if (document.activeElement !== inputRef.current) setHint((h) => (h + 1) % HINTS.length);
    }, 3000);
    return () => window.clearInterval(id);
  }, [rotate]);

  useEffect(() => {
    const q = query.trim();
    if (!q) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const base = getPublicEnv().NEXT_PUBLIC_API_URL.replace(/\/$/, '');
        const res = await fetch(`${base}/catalog/search?q=${encodeURIComponent(q)}&limit=20`, {
          signal: controller.signal,
        });
        const items = res.ok ? ((await res.json()) as ProductCard[]) : [];
        setFetched({ query: q, items: items.slice(0, MAX_RESULTS), total: items.length });
        setFocus(-1);
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setFetched({ query: q, items: [], total: 0 });
      }
    }, 150);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query]);

  const q = query.trim();
  const ready = q !== '' && fetched.query !== '';
  const finish = () => {
    setOpen(false);
    setQuery('');
    inputRef.current?.blur();
    onDone?.();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setOpen(false);
      return;
    }
    if (!fetched.items.length || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
    e.preventDefault();
    const n = fetched.items.length;
    setOpen(true);
    setFocus((i) => (e.key === 'ArrowDown' ? (i + 1) % n : (i - 1 + n) % n));
  };

  return (
    <form
      className="dh-search"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        const picked = focus >= 0 ? fetched.items[focus] : undefined;
        if (picked) router.push(productUrl(picked.slug));
        else if (q) router.push(`/collections?q=${encodeURIComponent(q)}`);
        else return;
        finish();
      }}
    >
      <span className="dh-search-ic">
        <DhSearchIcon />
      </span>
      <input
        ref={inputRef}
        type="search"
        name="q"
        value={query}
        placeholder={rotate ? HINTS[hint] : placeholder}
        aria-label="Search products"
        autoComplete="off"
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 180)}
        onKeyDown={onKeyDown}
      />
      <div className={`dh-suggest${open && ready ? ' show' : ''}`}>
        {fetched.items.length ? (
          <>
            {fetched.items.map((p, i) => (
              <Link
                key={p.id}
                href={productUrl(p.slug)}
                className={i === focus ? 'hl' : undefined}
                onClick={finish}
              >
                {p.image ? <img src={p.image.url} alt="" /> : <span />}
                <span className="t">{p.name}</span>
                <span className="pr">{formatPrice(p.price)}</span>
              </Link>
            ))}
            <Link
              className="all"
              href={`/collections?q=${encodeURIComponent(fetched.query)}`}
              onClick={finish}
            >
              See all {fetched.total} results →
            </Link>
          </>
        ) : (
          <div className="none">No products found for “{fetched.query}”.</div>
        )}
      </div>
    </form>
  );
}
