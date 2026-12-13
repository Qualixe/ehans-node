'use client';

import type { AdminNotification, AdminNotificationKind } from '@ehans/shared';
import Link from 'next/link';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { type DemoIconName, Icon } from './demo-icon';

const ICON: Record<AdminNotificationKind, [DemoIconName, string]> = {
  order: ['bag', 'var(--brand)'],
  message: ['msg', 'var(--info)'],
  review: ['check', 'var(--warn)'],
  comment: ['note', 'var(--violet)'],
  inbox: ['msg', 'var(--ok)'],
};

function ago(iso: string): string {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}

// "seen up to" time per admin, kept in this browser
const listeners = new Set<() => void>();
const seenKey = (userId: string) => `admin.notifications.seen:${userId}`;
function readSeen(userId: string): string {
  try {
    return localStorage.getItem(seenKey(userId)) ?? '';
  } catch {
    return '';
  }
}
function writeSeen(userId: string, iso: string) {
  try {
    localStorage.setItem(seenKey(userId), iso);
  } catch {
    /* storage unavailable */
  }
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  window.addEventListener('storage', l);
  return () => {
    listeners.delete(l);
    window.removeEventListener('storage', l);
  };
};

/** Top bar bell: new orders, messages, reviews and comments, updated live by the shell. */
export function NotificationBell({
  userId,
  items,
}: {
  userId: string;
  items: AdminNotification[];
}) {
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<AdminNotification | null>(null);
  const seen = useSyncExternalStore(
    subscribe,
    () => readSeen(userId),
    () => '',
  );
  const ref = useRef<HTMLDivElement>(null);
  const known = useRef<Set<string> | null>(null);
  const unread = items.filter((n) => !seen || n.at > seen);

  // something new arrived since the last check: show it briefly
  useEffect(() => {
    const ids = new Set(items.map((n) => n.id));
    if (known.current) {
      const fresh = items.find((n) => !known.current!.has(n.id) && (!seen || n.at > seen));
      if (fresh) {
        setToast(fresh);
        const t = window.setTimeout(() => setToast(null), 6000);
        known.current = ids;
        return () => window.clearTimeout(t);
      }
    }
    known.current = ids;
  }, [items, seen]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (
        e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  const markAll = () => {
    if (items[0]) writeSeen(userId, items[0].at > seen ? items[0].at : seen);
  };

  return (
    <div className="nb" ref={ref}>
      <button
        type="button"
        className="ibtn nb-btn"
        aria-label={`Notifications${unread.length ? ` (${unread.length} new)` : ''}`}
        title="Notifications"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="bell" />
        {unread.length ? (
          <span className="nb-count">{unread.length > 9 ? '9+' : unread.length}</span>
        ) : null}
      </button>
      {open ? (
        <div className="nb-panel" role="dialog" aria-label="Notifications">
          <div className="nb-head">
            <b>Notifications</b>
            {unread.length ? (
              <button type="button" className="nb-link" onClick={markAll}>
                Mark all as read
              </button>
            ) : null}
          </div>
          <div className="nb-list">
            {items.length ? (
              items.map((n) => {
                const [icon, colour] = ICON[n.kind];
                const isNew = !seen || n.at > seen;
                return (
                  <Link
                    key={n.id}
                    href={n.href}
                    className={`nb-item${isNew ? ' new' : ''}`}
                    onClick={() => setOpen(false)}
                  >
                    <span className="nb-ic" style={{ color: colour }}>
                      <Icon name={icon} />
                    </span>
                    <span className="nb-body">
                      <b>{n.title}</b>
                      <span className="nb-text">{n.text}</span>
                      <span className="nb-at">{ago(n.at)}</span>
                    </span>
                    {isNew ? <span className="nb-dot" aria-label="new"></span> : null}
                  </Link>
                );
              })
            ) : (
              <div className="nb-empty">Nothing waiting. New orders and messages show up here.</div>
            )}
          </div>
        </div>
      ) : null}
      {toast && !open ? (
        <div className="nb-toast" role="status">
          <Link href={toast.href} className="nb-toast-link" onClick={() => setToast(null)}>
            <span className="nb-ic" style={{ color: ICON[toast.kind][1] }}>
              <Icon name={ICON[toast.kind][0]} />
            </span>
            <span className="nb-body">
              <b>{toast.title}</b>
              <span className="nb-text">{toast.text}</span>
            </span>
          </Link>
          <button
            type="button"
            className="nb-toast-x"
            aria-label="Close notification"
            title="Close"
            onClick={() => setToast(null)}
          >
            <Icon name="x" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
