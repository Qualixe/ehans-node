'use client';

import type { OrderViewer, OrdersBeingViewed } from '@ehans/shared';
import { useCallback, useEffect, useState } from 'react';
import { orderLeft, orderViewing, ordersViewing } from '@/app/admin/(panel)/orders/panel-actions';

/** How often an open order tells the API "still here" (the API forgets a viewer after 30 s). */
const HEARTBEAT_MS = 10_000;

/** Runs `tick` now and every `ms` while the tab is visible (again as soon as it shows). */
function useVisibleInterval(tick: () => void, ms: number, active = true) {
  useEffect(() => {
    if (!active) return;
    const run = () => {
      if (!document.hidden) tick();
    };
    run();
    const t = window.setInterval(run, ms);
    document.addEventListener('visibilitychange', run);
    return () => {
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', run);
    };
  }, [tick, ms, active]);
}

/** While this order is open: the other staff who have it open too (empty for a new order). */
export function useOrderViewers(number: string | null): OrderViewer[] {
  const [viewers, setViewers] = useState<OrderViewer[]>([]);
  const tick = useCallback(() => {
    if (number) void orderViewing(number).then((v) => setViewers(v ?? []));
  }, [number]);
  useVisibleInterval(tick, HEARTBEAT_MS, !!number);
  useEffect(() => {
    if (!number) return;
    const leave = () => void orderLeft(number);
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      leave();
    };
  }, [number]);
  return number ? viewers : [];
}

/** Orders list: which orders other staff have open right now. */
export function useOrdersBeingViewed(): OrdersBeingViewed {
  const [open, setOpen] = useState<OrdersBeingViewed>({});
  const tick = useCallback(() => {
    void ordersViewing().then(setOpen);
  }, []);
  useVisibleInterval(tick, HEARTBEAT_MS);
  return open;
}

const names = (viewers: OrderViewer[]) =>
  viewers.length === 1
    ? viewers[0]!.name
    : `${viewers
        .slice(0, -1)
        .map((v) => v.name)
        .join(', ')} and ${viewers.at(-1)!.name}`;

const time = (iso: string) =>
  new Date(iso)
    .toLocaleTimeString('en-US', { timeZone: 'Asia/Dhaka', hour: 'numeric', minute: '2-digit' })
    .toLowerCase();

/** "Rahim is working on this order too" warning (order popup and order page). */
export function OrderViewersNotice({ viewers }: { viewers: OrderViewer[] }) {
  if (!viewers.length) return null;
  return (
    <div
      role="status"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '9px 12px',
        borderRadius: 10,
        fontSize: 13,
        lineHeight: 1.4,
        background: 'var(--warn-soft, #fff4dc)',
        color: 'var(--warn, #9a6200)',
        border: '1px solid color-mix(in srgb, var(--warn, #d48a00) 35%, transparent)',
      }}
    >
      <span aria-hidden style={{ fontSize: 16 }}>
        👀
      </span>
      <span>
        <b>{names(viewers)}</b> {viewers.length === 1 ? 'has' : 'have'} this order open too (since{' '}
        {time(viewers[0]!.since)}). Check with them before changing it.
      </span>
    </div>
  );
}

/** Orders list badge: "Rahim is viewing". */
export function OrderViewersBadge({ viewers }: { viewers?: OrderViewer[] }) {
  if (!viewers?.length) return null;
  return (
    <div
      className="small"
      title={`Open now: ${viewers.map((v) => `${v.name} (since ${time(v.since)})`).join(', ')}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        alignSelf: 'flex-start',
        padding: '1px 7px',
        borderRadius: 999,
        fontWeight: 600,
        background: 'var(--warn-soft, #fff4dc)',
        color: 'var(--warn, #9a6200)',
      }}
    >
      <span aria-hidden>👀</span>
      {names(viewers)} {viewers.length === 1 ? 'is' : 'are'} viewing
    </div>
  );
}

/** For the order page: heartbeat + the notice. */
export function OrderPresence({ number }: { number: string }) {
  const viewers = useOrderViewers(number);
  if (!viewers.length) return null;
  return (
    <div className="mb-6">
      <OrderViewersNotice viewers={viewers} />
    </div>
  );
}
