'use client';

import {
  BUMP_DISCOUNT_PERCENT,
  type OrderBump,
  type PostOfferChoice,
  postOfferPackPrice,
} from '@ehans/shared';
import { useState } from 'react';

const tk = (n: number) => `৳${Math.round(n).toLocaleString('en-US')}`;

/** What the shopper picked on the order bump, priced for the card (the API prices the line). */
export interface BumpPick {
  variantId: string | null;
  quantity: number;
  /** null = the offer's default (its variant, 1 piece): nothing to send */
  choice: PostOfferChoice | null;
  title: string | null;
  image: string | null;
  price: number;
  compareAt: number;
}

function priceOf(bump: OrderBump, variantId: string | null, quantity: number) {
  const variant = bump.variants?.find((v) => v.id === variantId);
  const pack = bump.packs?.find((p) => p.quantity === quantity) ?? null;
  return postOfferPackPrice(
    variant?.price ?? bump.compareAt,
    pack,
    bump.percent ?? BUMP_DISCOUNT_PERCENT,
  );
}

/**
 * The order bump's variant and pack (as the thank-you offer card). The pick resets whenever the
 * offer changes to another product, and falls back to the default when it is no longer offered.
 */
export function useBumpPick(bump: OrderBump | null) {
  const [state, setState] = useState<{
    productId: string | null;
    variantId: string | null;
    quantity: number;
  }>({ productId: null, variantId: null, quantity: 1 });
  const same = bump !== null && state.productId === bump.productId;
  const variant = same ? bump.variants?.find((v) => v.id === state.variantId) : undefined;
  const pack = same ? bump.packs?.find((p) => p.quantity === state.quantity) : undefined;
  const variantId = variant?.id ?? bump?.variantId ?? null;
  const quantity = pack ? pack.quantity : 1;

  const pick: BumpPick | null = bump
    ? (() => {
        const { total, compareAt } = priceOf(bump, variantId, quantity);
        const custom = variantId !== bump.variantId || quantity > 1;
        return {
          variantId,
          quantity,
          choice: custom ? { variantId, quantity } : null,
          title: variant?.title ?? bump.variantTitle,
          image: variant?.image ?? bump.image,
          price: total,
          compareAt,
        };
      })()
    : null;

  const shelf = (id: string | null) =>
    bump?.variants?.length
      ? (bump.variants.find((v) => v.id === id)?.stock ?? 0)
      : (bump?.stock ?? Number.POSITIVE_INFINITY);

  return {
    pick,
    setVariant: (id: string) =>
      bump &&
      setState({
        productId: bump.productId,
        variantId: id,
        // a pack bigger than this option's shelf goes back to 1 piece
        quantity: quantity > shelf(id) ? 1 : quantity,
      }),
    setQuantity: (q: number) =>
      bump && setState({ productId: bump.productId, variantId, quantity: q }),
    shelf,
  };
}

/**
 * The bump's option and pack buttons (`.bump-opts`, styled per checkout: `.qx` and `.lpd`).
 * Nothing when the product has one option and no packs.
 */
export function BumpOptions({
  bump,
  picker,
}: {
  bump: OrderBump;
  picker: ReturnType<typeof useBumpPick>;
}) {
  const { pick } = picker;
  const variants = bump.variants ?? [];
  const packs = bump.packs ?? [];
  if (!pick || (variants.length < 2 && !packs.length)) return null;
  const shelf = picker.shelf(pick.variantId);
  return (
    <div className="bump-pick">
      {variants.length > 1 ? (
        <div className="bump-opts" role="radiogroup" aria-label="অপশন">
          {variants.map((v) => (
            <button
              key={v.id}
              type="button"
              role="radio"
              aria-checked={pick.variantId === v.id}
              className={pick.variantId === v.id ? 'on' : undefined}
              onClick={() => picker.setVariant(v.id)}
            >
              {v.title}
            </button>
          ))}
        </div>
      ) : null}
      {packs.length ? (
        <div className="bump-opts bump-packs" role="radiogroup" aria-label="প্যাক">
          {[{ quantity: 1, title: bump.singleTitle || '১ পিস' }, ...packs].map((p) => (
            <button
              key={p.quantity}
              type="button"
              role="radio"
              aria-checked={pick.quantity === p.quantity}
              className={pick.quantity === p.quantity ? 'on' : undefined}
              disabled={p.quantity > shelf}
              onClick={() => picker.setQuantity(p.quantity)}
            >
              {p.title || `${p.quantity} পিস`}
              <small>{tk(priceOf(bump, pick.variantId, p.quantity).total)}</small>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
