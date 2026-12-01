'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useSyncExternalStore } from 'react';
import { Icon } from './demo-icon';

const SLOT_ID = 'admin-top-slot';
const noSubscribe = () => () => undefined;

/**
 * A short notice shown in the admin top bar (between the page title and the bell), for page
 * warnings that shouldn't push the page down. The full explanation is in the tooltip.
 */
export function HeaderNotice({
  text,
  detail,
  href,
  action,
}: {
  text: ReactNode;
  detail: string;
  href?: string;
  action?: string;
}) {
  // the slot lives in the shell's header; it exists only in the browser
  const slot = useSyncExternalStore(
    noSubscribe,
    () => document.getElementById(SLOT_ID),
    () => null,
  );
  if (!slot) return null;
  return createPortal(
    <div className="top-notice" role="note" title={detail}>
      <Icon name="alert" />
      <span className="top-notice-text">{text}</span>
      {href && action ? (
        <Link href={href} className="top-notice-link">
          {action} →
        </Link>
      ) : null}
    </div>,
    slot,
  );
}

/** Sold lines whose product has no cost: profit reads too high. */
export function MissingCostNotice({ n }: { n: number }) {
  if (!n) return null;
  return (
    <HeaderNotice
      text={
        <>
          <b>{n}</b> {n === 1 ? 'sale has' : 'sales have'} no product cost
        </>
      }
      detail={`${n} sold ${n === 1 ? 'line has' : 'lines have'} no product cost, so profit counts ${n === 1 ? 'it' : 'them'} at ৳0 cost and reads too high. Set "Cost per item" on each product.`}
      href="/admin/products"
      action="Set costs"
    />
  );
}
