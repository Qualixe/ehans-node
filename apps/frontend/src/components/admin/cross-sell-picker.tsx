'use client';

import type { AdminCrossSellItem } from '@ehans/shared';
import { useState } from 'react';
import { money } from '@/lib/admin/format';
import { AdminIcon } from './icon';
import { ProductPickerModal } from './product-picker-modal';

const MAX_DEFAULT = 6;

/**
 * Picks the products shown in one product-page section ("Buy it with" or "Complete your …"):
 * the search box and "Browse" open Shopify's "Add products" window (`ProductPickerModal`); picked
 * products can be reordered and removed, and their names open the product in a new tab.
 */
export function CrossSellPicker({
  label,
  value,
  onChange,
  search,
  excludeId,
  disabled = false,
  max: MAX = MAX_DEFAULT,
}: {
  label: string;
  value: AdminCrossSellItem[];
  onChange: (next: AdminCrossSellItem[]) => void;
  search: (q: string, page?: number) => Promise<AdminCrossSellItem[]>;
  excludeId?: string;
  disabled?: boolean;
  /** How many products can be picked (default 6). */
  max?: number;
}) {
  // the "Add products" window: open with what was typed in the box
  const [browse, setBrowse] = useState<string | null>(null);
  const full = value.length >= MAX;
  const move = (from: number, to: number) => {
    const next = [...value];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item!);
    onChange(next);
  };

  return (
    <div>
      <p className="mb-1.5 text-sm text-slate-300">
        {label}{' '}
        <span className="text-xs text-slate-500">
          ({value.length}/{MAX})
        </span>
      </p>
      {value.length ? (
        <ul className="mb-2 divide-y divide-ink-700 rounded-xl border border-ink-600">
          {value.map((item, index) => (
            <li key={item.id} className="flex items-center gap-3 px-3 py-2">
              {item.image ? (
                <img src={item.image} alt="" className="size-9 shrink-0 rounded-lg object-cover" />
              ) : (
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-ink-800 text-slate-500">
                  <AdminIcon name="image" className="size-4" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <a
                  href={`/admin/products/${item.id}/edit`}
                  target="_blank"
                  rel="noopener"
                  className="block truncate text-sm text-slate-100 hover:underline"
                  title="Open this product in a new tab"
                >
                  {item.name}
                </a>
                <p className="text-xs text-slate-500">
                  {money(item.price)}
                  {item.isActive ? '' : ' · hidden from the store'}
                </p>
              </div>
              <button
                type="button"
                className="grid size-7 place-items-center rounded-lg text-slate-400 hover:bg-ink-700 hover:text-fg disabled:opacity-30"
                title="Move up"
                disabled={disabled || index === 0}
                onClick={() => move(index, index - 1)}
              >
                <AdminIcon name="arrow-up" className="size-3.5" />
              </button>
              <button
                type="button"
                className="grid size-7 place-items-center rounded-lg text-slate-400 hover:bg-ink-700 hover:text-fg disabled:opacity-30"
                title="Move down"
                disabled={disabled || index === value.length - 1}
                onClick={() => move(index, index + 1)}
              >
                <AdminIcon name="arrow-down" className="size-3.5" />
              </button>
              <button
                type="button"
                className="grid size-7 place-items-center rounded-lg text-slate-400 hover:bg-rose-500/10 hover:text-rose-400"
                title="Remove"
                disabled={disabled}
                onClick={() => onChange(value.filter((v) => v.id !== item.id))}
              >
                <AdminIcon name="x" className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <AdminIcon
            name="search"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-500"
          />
          <input
            type="search"
            className="admin-input pl-9"
            placeholder={full && MAX > 1 ? `Up to ${MAX} products` : 'Search products'}
            value=""
            disabled={disabled}
            // typing or clicking opens the window with the search in it
            onChange={(e) => setBrowse(e.target.value)}
            onClick={() => setBrowse('')}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                setBrowse('');
              }
            }}
            aria-label={`Search products for ${label}`}
          />
        </div>
        <button
          type="button"
          className="rounded-xl px-3.5 text-[13px] font-medium text-slate-200 ring-1 ring-ink-600 hover:bg-ink-800 disabled:opacity-50"
          disabled={disabled}
          onClick={() => setBrowse('')}
        >
          Browse
        </button>
      </div>
      {browse !== null ? (
        <ProductPickerModal
          title={MAX === 1 ? 'Select product' : 'Add products'}
          max={MAX}
          value={value}
          search={search}
          excludeId={excludeId}
          initialQuery={browse}
          onPick={onChange}
          onClose={() => setBrowse(null)}
        />
      ) : null}
    </div>
  );
}
