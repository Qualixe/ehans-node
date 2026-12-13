'use client';

import type { AdminBundleInput } from '@ehans/shared';
import { useState } from 'react';
import { money } from '@/lib/admin/format';
import { AdminIcon } from './icon';
import { MediaPicker } from './media-picker';

/** One bundle card as typed (numbers stay text until the form is saved). */
export interface BundleRow {
  title: string;
  quantity: string;
  compareAtPrice: string;
  price: string;
  cost: string;
  badge: string;
  perPieceText: string;
  /** package picture path; '' = automatic */
  image: string;
  freeDelivery: boolean;
  isDefault: boolean;
}

const BADGES = [
  'Most Popular 🔥',
  'Best Deal ⭐',
  'Best Value 💎',
  'Limited Offer ⏰',
  'Family Pack 👨‍👩‍👧',
];

const num = (value: string) => Number(value.replace(/[^\d]/g, '')) || 0;
const digits = (value: string) => value.replace(/[^\d]/g, '').slice(0, 8);
const pcs = (q: number) => `${q} ${q > 1 ? 'pcs' : 'pc'}`;

export const toBundleRow = (b: AdminBundleInput): BundleRow => ({
  title: b.title,
  quantity: String(b.quantity),
  compareAtPrice: b.compareAtPrice ? String(b.compareAtPrice) : '',
  price: b.price ? String(b.price) : '',
  cost: b.cost ? String(b.cost) : '',
  badge: b.badge ?? '',
  perPieceText: b.perPieceText ?? '',
  image: b.image ?? '',
  freeDelivery: b.freeDelivery,
  isDefault: b.isDefault,
});

/** Cards left completely empty are dropped; the API checks the rest (pieces, prices, cost). */
export const fromBundleRows = (rows: BundleRow[]): AdminBundleInput[] =>
  rows
    .filter((r) => r.quantity || r.price || r.cost || r.title.trim())
    .map((r) => ({
      title: r.title.trim(),
      quantity: num(r.quantity),
      compareAtPrice: num(r.compareAtPrice) || null,
      price: num(r.price),
      cost: num(r.cost),
      badge: r.badge.trim() || null,
      perPieceText: r.perPieceText.trim() || null,
      image: r.image || null,
      freeDelivery: r.freeDelivery,
      isDefault: r.isDefault,
    }));

/**
 * Product form "Bundle offers" (client's demo pfBundles): "Sell as bundles" switch, one card per
 * bundle (title, pieces, regular / sale price and buying cost for all the pieces, badge,
 * per-piece text) with its profit, "Add bundle", and the cards the customer sees.
 */
export function BundleOffersEditor({
  enabled,
  rows,
  unit,
  images,
  disabled,
  onToggle,
  onChange,
}: {
  enabled: boolean;
  rows: BundleRow[];
  /** The product's one-piece price, regular price and cost (first bundle when switched on). */
  unit: { price: number; compareAtPrice: number | null; cost: number | null };
  /** the product's photos (saved and picked from Files): package picture choices */
  images: string[];
  disabled: boolean;
  onToggle: (on: boolean) => void;
  onChange: (rows: BundleRow[]) => void;
}) {
  /** the bundle whose picture is being picked from Files */
  const [picking, setPicking] = useState<number | null>(null);
  const setRow = (i: number, patch: Partial<BundleRow>) =>
    onChange(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));

  const toggle = (on: boolean) => {
    onToggle(on);
    // demo setBMode: the first bundle is "Single piece" at the product's own prices
    if (on && !rows.length) {
      onChange([
        {
          title: 'Single piece',
          quantity: '1',
          compareAtPrice: unit.compareAtPrice ? String(unit.compareAtPrice) : '',
          price: unit.price ? String(unit.price) : '',
          cost: unit.cost ? String(unit.cost) : '',
          badge: '',
          perPieceText: '',
          image: '',
          freeDelivery: false,
          isDefault: true,
        },
      ]);
    }
  };

  const add = () => {
    // demo pfBAdd: one more piece than the last bundle, its cost per piece carried over
    const last = rows[rows.length - 1];
    const lastQ = last ? num(last.quantity) : 0;
    const q = lastQ + 1;
    const cost = last && lastQ ? Math.round((num(last.cost) / lastQ) * q) : 0;
    onChange([
      ...rows,
      {
        title: '',
        quantity: String(q),
        compareAtPrice: '',
        price: '',
        cost: cost ? String(cost) : '',
        badge: '',
        perPieceText: '',
        image: '',
        freeDelivery: false,
        isDefault: false,
      },
    ]);
  };

  const preview = rows
    .map((r) => ({ ...r, q: num(r.quantity), p: num(r.price), was: num(r.compareAtPrice) }))
    .filter((r) => r.q && r.p)
    .sort((a, b) => a.q - b.q);
  const selected = Math.max(
    0,
    preview.findIndex((r) => r.isDefault),
  );

  return (
    <section className="admin-card space-y-3 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-fg">
          <AdminIcon name="box" className="size-4 text-slate-400" />
          Bundle offers
        </h2>
        <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-200">
          <input
            type="checkbox"
            className="peer sr-only"
            checked={enabled}
            disabled={disabled}
            onChange={(e) => toggle(e.target.checked)}
          />
          <span className="relative h-5 w-9 rounded-full bg-ink-600 transition peer-checked:bg-blue-600 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500/50 after:absolute after:top-0.5 after:left-0.5 after:size-4 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-4" />
          Sell as bundles
        </label>
      </div>
      <p className="text-xs text-slate-500">
        {enabled
          ? 'Each bundle has its own price and buying cost. A 3-piece bundle takes 3 pieces out of stock.'
          : 'Turn on to sell 1 piece, 2 pieces, 3 pieces… each at its own price.'}
      </p>

      {enabled ? (
        <>
          {rows.map((r, i) => {
            const q = num(r.quantity);
            const p = num(r.price);
            const c = num(r.cost);
            const profit = p - c;
            return (
              <div key={i} className="space-y-3 rounded-xl border border-ink-600 p-3">
                <div className="grid grid-cols-[22px_1fr_86px_32px] items-center gap-2">
                  <span className="grid size-[22px] place-items-center rounded-full bg-[#1F2329] text-[11px] font-bold text-white">
                    {i + 1}
                  </span>
                  <input
                    className="admin-input"
                    maxLength={80}
                    aria-label="Bundle title"
                    placeholder={`Bundle title, e.g. ${q > 1 ? `${q} pieces family pack` : 'Single piece'}`}
                    value={r.title}
                    disabled={disabled}
                    onChange={(e) => setRow(i, { title: e.target.value })}
                  />
                  <label className="relative block">
                    <input
                      className="admin-input pr-9"
                      inputMode="numeric"
                      aria-label="Pieces"
                      value={r.quantity}
                      disabled={disabled}
                      onChange={(e) => setRow(i, { quantity: digits(e.target.value).slice(0, 3) })}
                    />
                    <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-slate-500">
                      pcs
                    </span>
                  </label>
                  <button
                    type="button"
                    className="grid size-8 place-items-center rounded-lg text-red-400 hover:bg-red-500/10"
                    aria-label="Remove bundle"
                    disabled={disabled}
                    onClick={() => onChange(rows.filter((_, k) => k !== i))}
                  >
                    <AdminIcon name="x" className="size-4" />
                  </button>
                </div>
                <div className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[1fr_1fr_1fr_88px]">
                  <label className="block text-xs text-slate-400">
                    <span className="mb-1 block">Regular price ৳</span>
                    <input
                      className="admin-input"
                      inputMode="numeric"
                      placeholder="Crossed out"
                      value={r.compareAtPrice}
                      disabled={disabled}
                      onChange={(e) => setRow(i, { compareAtPrice: digits(e.target.value) })}
                    />
                  </label>
                  <label className="block text-xs text-slate-400">
                    <span className="mb-1 block">Sale price ৳ *</span>
                    <input
                      className="admin-input"
                      inputMode="numeric"
                      value={r.price}
                      disabled={disabled}
                      onChange={(e) => setRow(i, { price: digits(e.target.value) })}
                    />
                  </label>
                  <label className="block text-xs text-slate-400">
                    <span className="mb-1 block">Buying cost ৳ *</span>
                    <input
                      className="admin-input"
                      inputMode="numeric"
                      placeholder={`For all ${q || ''} pcs`}
                      value={r.cost}
                      disabled={disabled}
                      onChange={(e) => setRow(i, { cost: digits(e.target.value) })}
                    />
                  </label>
                  <div className="flex flex-col items-end pb-1">
                    {p && c ? (
                      <>
                        <b
                          className={`text-[15px] font-bold ${profit > 0 ? 'text-emerald-400' : 'text-red-400'}`}
                        >
                          {money(profit)}
                        </b>
                        <small className="text-[11px] whitespace-nowrap text-slate-500">
                          {q > 1
                            ? `${money(Math.round(p / q))} / piece`
                            : `${Math.round((profit / p) * 100)}% margin`}
                        </small>
                      </>
                    ) : (
                      <>
                        <b className="text-[15px] text-slate-500">—</b>
                        <small className="text-[11px] text-slate-500">Profit</small>
                      </>
                    )}
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="block text-xs text-slate-400">
                    <span className="mb-1 block">
                      Badge <span className="text-slate-500">· optional</span>
                    </span>
                    <input
                      className="admin-input"
                      maxLength={60}
                      list="bundle-badges"
                      placeholder="e.g. Most Popular 🔥"
                      value={r.badge}
                      disabled={disabled}
                      onChange={(e) => setRow(i, { badge: e.target.value })}
                    />
                  </label>
                  <label className="block text-xs text-slate-400">
                    <span className="mb-1 block">
                      Per piece text <span className="text-slate-500">· optional</span>
                    </span>
                    <input
                      className="admin-input"
                      maxLength={40}
                      placeholder={`e.g. ${q && p ? `৳${Math.round(p / q)}/Pcs` : '৳175/Pcs'}`}
                      value={r.perPieceText}
                      disabled={disabled}
                      onChange={(e) => setRow(i, { perPieceText: e.target.value })}
                    />
                  </label>
                </div>
                <div className="text-xs text-slate-400">
                  <span className="mb-1 block">
                    Package picture{' '}
                    <span className="text-slate-500">
                      · optional, shown on landing pages (none = a product photo)
                    </span>
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[...new Set([...images, ...(r.image ? [r.image] : [])])].map((path) => (
                      <button
                        key={path}
                        type="button"
                        disabled={disabled}
                        title={
                          r.image === path
                            ? 'Chosen: click again for automatic'
                            : 'Use this picture'
                        }
                        aria-pressed={r.image === path}
                        onClick={() => setRow(i, { image: r.image === path ? '' : path })}
                        className={`size-11 overflow-hidden rounded-lg border-2 ${
                          r.image === path
                            ? 'border-[#ff5554]'
                            : 'border-transparent opacity-70 hover:opacity-100'
                        }`}
                      >
                        <img src={path} alt="" className="size-full object-cover" />
                      </button>
                    ))}
                    <button
                      type="button"
                      className="admin-btn-secondary px-2.5 py-1.5 text-xs"
                      disabled={disabled}
                      onClick={() => setPicking(i)}
                    >
                      From Files
                    </button>
                    {r.image ? (
                      <button
                        type="button"
                        className="text-xs text-slate-400 underline hover:text-fg"
                        disabled={disabled}
                        onClick={() => setRow(i, { image: '' })}
                      >
                        Automatic
                      </button>
                    ) : null}
                  </div>
                </div>
                <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-300">
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="bundle-default"
                      className="size-3.5 accent-blue-600"
                      checked={r.isDefault}
                      disabled={disabled}
                      onChange={() => onChange(rows.map((x, k) => ({ ...x, isDefault: k === i })))}
                    />
                    Selected when the page opens
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="size-3.5 accent-blue-600"
                      checked={r.freeDelivery}
                      disabled={disabled}
                      onChange={(e) => setRow(i, { freeDelivery: e.target.checked })}
                    />
                    Free delivery
                  </label>
                </div>
              </div>
            );
          })}
          {picking !== null ? (
            <MediaPicker
              kind="image"
              max={1}
              taken={[]}
              onPick={(files) => {
                if (files[0]) setRow(picking, { image: files[0].path });
              }}
              onClose={() => setPicking(null)}
            />
          ) : null}
          <datalist id="bundle-badges">
            {BADGES.map((b) => (
              <option key={b} value={b} />
            ))}
          </datalist>
          {rows.length < 10 ? (
            <button type="button" className="admin-btn-secondary" disabled={disabled} onClick={add}>
              <AdminIcon name="plus" className="size-4" />
              Add bundle
            </button>
          ) : null}

          <div className="space-y-2 border-t border-dashed border-ink-600 pt-3">
            <p className="text-[11px] font-bold tracking-wide text-slate-500 uppercase">
              Customer sees
            </p>
            {preview.length ? (
              <div className="space-y-3 pt-1">
                {preview.map((b, k) => {
                  const save = b.was > b.p ? Math.round((1 - b.p / b.was) * 100) : 0;
                  const on = k === selected;
                  return (
                    <div
                      key={`${b.q}-${k}`}
                      className={`relative flex items-center gap-2.5 rounded-[10px] border px-3 py-2.5 ${
                        on ? 'border-[#ff5554] bg-[#ff5554]/5' : 'border-ink-600 bg-ink-900'
                      }`}
                    >
                      {b.badge.trim() ? (
                        <span className="absolute -top-2.5 right-2.5 rounded-[5px] bg-[#1F2329] px-[7px] py-0.5 text-[10.5px] font-bold text-white">
                          {b.badge}
                        </span>
                      ) : null}
                      <span
                        className={`size-4 flex-none rounded-full border-2 ${
                          on
                            ? 'border-[#ff5554] bg-[#ff5554] shadow-[inset_0_0_0_3px_#fff]'
                            : 'border-slate-500'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div>
                          <b className="text-[13.5px] font-semibold text-fg">
                            {b.title.trim() || pcs(b.q)}
                          </b>
                          {save ? (
                            <span className="ml-1.5 rounded bg-[#ff5554] px-1.5 py-px text-[10.5px] font-bold text-white">
                              Save {save}%
                            </span>
                          ) : null}
                        </div>
                        {b.perPieceText.trim() ? (
                          <small className="block text-[11.5px] text-slate-500">
                            {b.perPieceText}
                          </small>
                        ) : null}
                      </div>
                      <div className="flex flex-col items-end">
                        {b.was > b.p ? (
                          <s className="text-[11.5px] text-[#ff5554]">{money(b.was)}</s>
                        ) : null}
                        <b className="text-sm text-fg">{money(b.p)}</b>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-500">Add a sale price to see the preview</p>
            )}
          </div>
        </>
      ) : null}
    </section>
  );
}
