'use client';

import type { AdminCrossSellItem } from '@ehans/shared';
import { useEffect, useRef, useState } from 'react';
import { money } from '@/lib/admin/format';
import { AdminIcon } from './icon';

/** What the list can show besides the cross-sell item (sent by the product search). */
type Row = AdminCrossSellItem & { isDraft?: boolean; stock?: number; variantCount?: number };

const PAGE_SIZE = 20;

/**
 * Shopify's "Add products" window: search as you type (empty = every product), a row per product
 * with its photo, status, stock and price, ticks up to `max` (one = pick and replace), "Load more",
 * then Cancel / Add. Ticks start from the products already picked; Add keeps their order and puts
 * new ones after them.
 */
export function ProductPickerModal({
  title,
  max,
  value,
  search,
  excludeId,
  initialQuery = '',
  onPick,
  onClose,
}: {
  title: string;
  max: number;
  value: AdminCrossSellItem[];
  search: (q: string, page?: number) => Promise<AdminCrossSellItem[]>;
  excludeId?: string;
  initialQuery?: string;
  onPick: (next: AdminCrossSellItem[]) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState(initialQuery);
  const [query, setQuery] = useState(initialQuery.trim());
  const [rows, setRows] = useState<Row[]>([]);
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<AdminCrossSellItem[]>(value);

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
  }, []);

  // search as you type
  useEffect(() => {
    const t = window.setTimeout(() => setQuery(q.trim()), 300);
    return () => window.clearTimeout(t);
  }, [q]);

  // page 1 again whenever the search changes; later pages are appended
  const [loadedQuery, setLoadedQuery] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    const first = loadedQuery !== query;
    const want = first ? 1 : page;
    search(query, want)
      .then((found) => {
        if (!live) return;
        setRows((r) =>
          first ? found : [...r, ...found.filter((f) => !r.some((x) => x.id === f.id))],
        );
        setMore(found.length >= PAGE_SIZE);
        setLoadedQuery(query);
        if (first) setPage(1);
        setError(null);
      })
      .catch(() => {
        if (!live) return;
        setError('Could not load products. Try again.');
        setLoadedQuery(query);
      })
      .finally(() => live && setLoadingMore(false));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loadedQuery only marks what is shown
  }, [query, page, search]);

  // a new search is loading (typed, or not answered yet) or the next page is
  const loading = loadingMore || loadedQuery !== q.trim();
  const shown = rows.filter((r) => r.id !== excludeId);
  const isOn = (id: string) => chosen.some((c) => c.id === id);
  const full = max > 1 && chosen.length >= max;
  const toggle = (row: Row) => {
    const item: AdminCrossSellItem = {
      id: row.id,
      name: row.name,
      price: row.price,
      image: row.image,
      isActive: row.isActive,
    };
    if (max === 1) setChosen(isOn(row.id) ? [] : [item]);
    else if (isOn(row.id)) setChosen(chosen.filter((c) => c.id !== row.id));
    else if (!full) setChosen([...chosen, item]);
  };
  const changed = chosen.length !== value.length || chosen.some((c, i) => c.id !== value[i]?.id);

  return (
    <dialog
      ref={dialog}
      className="m-auto h-[min(40rem,calc(100vh-2rem))] w-[min(40rem,calc(100vw-2rem))] rounded-2xl bg-transparent p-0 backdrop:bg-black/50"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialog.current) dialog.current?.close();
      }}
    >
      <div className="flex h-full flex-col overflow-hidden rounded-2xl bg-ink-900 shadow-2xl">
        {/* header */}
        <div className="flex items-center justify-between border-b border-ink-700 px-5 py-4">
          <h2 className="text-[15px] font-semibold text-slate-100">{title}</h2>
          <button
            type="button"
            className="grid size-8 place-items-center rounded-full text-slate-400 ring-1 ring-ink-600 hover:bg-ink-800 hover:text-slate-100"
            aria-label="Close"
            onClick={() => dialog.current?.close()}
          >
            <AdminIcon name="x" className="size-4" />
          </button>
        </div>

        {/* search */}
        <div className="border-b border-ink-700 px-5 py-3">
          <div className="relative">
            <AdminIcon
              name="search"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-500"
            />
            <input
              type="search"
              className="admin-input w-full rounded-xl pl-9"
              placeholder="Search products"
              value={q}
              autoFocus
              onChange={(e) => setQ(e.target.value)}
              aria-label="Search products"
            />
          </div>
        </div>

        {/* list */}
        <div className="min-h-0 flex-1 overflow-y-auto">
          {error ? <p className="px-5 py-3 text-[13px] text-rose-400">{error}</p> : null}
          <ul className="divide-y divide-ink-700">
            {shown.map((row) => {
              const on = isOn(row.id);
              const off = !on && full;
              return (
                <li key={row.id}>
                  <button
                    type="button"
                    role={max === 1 ? 'radio' : 'checkbox'}
                    aria-checked={on}
                    disabled={off}
                    className={`flex w-full items-center gap-3 px-5 py-2.5 text-left ${on ? 'bg-ink-800' : 'hover:bg-ink-850'} disabled:cursor-not-allowed disabled:opacity-40`}
                    onClick={() => toggle(row)}
                  >
                    <span
                      className={`grid size-4 shrink-0 place-items-center border ${max === 1 ? 'rounded-full' : 'rounded'} ${on ? 'border-slate-100 bg-slate-100 text-ink-900' : 'border-slate-400'}`}
                      aria-hidden="true"
                    >
                      {on ? (
                        max === 1 ? (
                          <span className="size-1.5 rounded-full bg-ink-900" />
                        ) : (
                          <AdminIcon name="check" className="size-3" />
                        )
                      ) : null}
                    </span>
                    {row.image ? (
                      <img
                        src={row.image}
                        alt=""
                        className="size-10 shrink-0 rounded-lg border border-ink-600 object-cover"
                      />
                    ) : (
                      <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-ink-600 bg-ink-800 text-slate-500">
                        <AdminIcon name="image" className="size-4" />
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] text-slate-100">{row.name}</span>
                      <span className="block text-xs text-slate-500">
                        {[
                          row.isDraft ? 'Draft' : !row.isActive ? 'Hidden from the store' : null,
                          row.stock !== undefined
                            ? row.stock > 0
                              ? `${row.stock} in stock`
                              : 'Out of stock'
                            : null,
                          row.variantCount && row.variantCount > 1
                            ? `${row.variantCount} variants`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </span>
                    <span className="shrink-0 text-[13px] text-slate-300">{money(row.price)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {!loading && !shown.length && !error ? (
            <p className="py-10 text-center text-[13px] text-slate-400">
              {query ? 'No products found. Try another search.' : 'No products yet.'}
            </p>
          ) : null}
          {loading ? (
            <p className="py-4 text-center text-xs text-slate-500">Loading…</p>
          ) : more ? (
            <div className="py-3 text-center">
              <button
                type="button"
                className="rounded-lg px-3 py-1.5 text-[13px] font-medium text-slate-200 ring-1 ring-ink-600 hover:bg-ink-800"
                onClick={() => {
                  setLoadingMore(true);
                  setPage((p) => p + 1);
                }}
              >
                Load more
              </button>
            </div>
          ) : null}
        </div>

        {/* footer */}
        <div className="flex items-center gap-2 border-t border-ink-700 px-5 py-3">
          <span className="text-[13px] text-slate-400">
            {chosen.length}/{max} {max === 1 ? 'product' : 'products'} selected
          </span>
          <div className="ml-auto flex gap-2">
            <button
              type="button"
              className="rounded-lg px-3 py-1.5 text-[13px] font-medium text-slate-200 ring-1 ring-ink-600 hover:bg-ink-800"
              onClick={() => dialog.current?.close()}
            >
              Cancel
            </button>
            <button
              type="button"
              className="admin-btn-primary px-3 py-1.5 text-[13px]"
              disabled={!changed}
              onClick={() => {
                // products already picked keep their order; new ones go after them
                const kept = value.filter((v) => isOn(v.id));
                const added = chosen.filter((c) => !value.some((v) => v.id === c.id));
                onPick([...kept, ...added]);
                dialog.current?.close();
              }}
            >
              {max === 1 ? 'Select' : 'Add'}
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
