'use client';

import type { AdminCrossSellItem } from '@ehans/shared';
import { useState } from 'react';
import { money } from '@/lib/admin/format';
import { AdminIcon } from './icon';
import { ProductPickerModal } from './product-picker-modal';

const MAX_DEFAULT = 6;

/**
 * Picks the products shown in one product-page section ("Buy it with" or "Complete your …"):
 * one button opens Shopify's "Add products" window (`ProductPickerModal`, search there); picked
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
      {/* one button opens the "Add products" window (search and pick there) */}
      <button
        type="button"
        className="inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-[13px] font-medium text-slate-200 ring-1 ring-ink-600 hover:bg-ink-800 disabled:opacity-50"
        disabled={disabled}
        onClick={() => setBrowse('')}
        aria-label={`${MAX === 1 ? 'Select product' : 'Add products'} for ${label}`}
      >
        <AdminIcon name="plus" className="size-4" />
        {MAX === 1
          ? value.length
            ? 'Change product'
            : 'Select product'
          : full
            ? 'Change products'
            : 'Add products'}
      </button>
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
