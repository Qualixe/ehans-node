'use client';

import { ORDER_STATUS_LABELS, type OrderStatusName } from '@ehans/shared';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { hasDemoIcon, Icon, type DemoIconName } from '../demo-icon';
import { AdminIcon } from '../icon';

/** The order panel's status colours: the demo's .pill .t-* classes. */
export const STATUS_PILL: Record<OrderStatusName, string> = {
  pending: 'pill t-new',
  confirmed: 'pill t-confirmed',
  no_answer: 'pill t-noanswer',
  follow_up: 'pill t-hold',
  ready: 'pill t-packed',
  shipped: 'pill t-shipped',
  delivered: 'pill t-delivered',
  partial: 'pill t-partial',
  returned: 'pill t-returned',
  fake: 'pill t-fake',
  cancelled: 'pill t-cancelled',
};

/** Tab dots (demo TAB_DOT). */
export const STATUS_DOT: Record<string, string> = {
  pending: '#2F6DB0',
  confirmed: '#22865A',
  no_answer: '#D9822B',
  follow_up: '#C9A227',
  ready: '#6A55B5',
  shipped: '#8B5CF6',
  delivered: '#16A34A',
  partial: '#3A9E9A',
  returned: '#64748B',
  fake: '#B91C1C',
  cancelled: '#E5484D',
  dup: '#D97706',
  blocked: '#7F1D1D',
};

export function StatusPill({
  status,
  children,
}: {
  status: OrderStatusName;
  children?: ReactNode;
}) {
  return (
    <span className={STATUS_PILL[status]}>
      <span className="dot"></span>
      {ORDER_STATUS_LABELS[status]}
      {children}
    </span>
  );
}

/** Icons by name: the demo set first, the older admin set for names it lacks. */
const ICON_ALIAS: Record<string, DemoIconName> = {
  printer: 'print',
  message: 'msg',
  clock: 'hist',
  cart: 'bag',
  settings: 'gear',
  wallet: 'bank',
  megaphone: 'mega',
  chart: 'hist',
  monitor: 'pos',
  warehouse: 'box',
  external: 'globe',
};
export function PIcon({ name, className }: { name: string; className?: string }) {
  const n = hasDemoIcon(name) ? name : ICON_ALIAS[name];
  return n ? (
    <Icon name={n} className={className} />
  ) : (
    <AdminIcon name={name} className={className ? `i ${className}` : 'i'} />
  );
}

const AV = ['#2F6DB0', '#22865A', '#6A55B5', '#D9822B', '#C23B6B', '#13A39A', '#B45309', '#4F46E5'];
const hash = (s: string) =>
  [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .map((w) => w[0] ?? '')
    .slice(0, 2)
    .join('')
    .toUpperCase();

/** The demo's avatar: initials on a soft tint of the person's colour. */
export function Avatar({ name, size = 22 }: { name: string; size?: number }) {
  const c = AV[hash(name) % AV.length];
  return (
    <span
      className="avatar"
      style={{
        width: size,
        height: size,
        background: `color-mix(in srgb,${c} 14%,var(--surface))`,
        color: c,
        fontSize: Math.round(size * 0.38),
      }}
      title={name}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}

// ---------------------------------------------------------------- formatting

export const tk = (n: number) => `৳${Math.round(n).toLocaleString('en-US')}`;
export const fmtPhone = (p: string) => (/^01\d{9}$/.test(p) ? `${p.slice(0, 5)}-${p.slice(5)}` : p);
export function ago(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}
/** "18 Nov 2026 · 9:09 PM" in Dhaka */
export const clock = (iso: string) => {
  const d = new Date(iso);
  return `${d.toLocaleDateString('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', year: 'numeric' })} · ${d.toLocaleTimeString('en-US', { timeZone: 'Asia/Dhaka', hour: 'numeric', minute: '2-digit' })}`;
};

// ---------------------------------------------------------------- toast

type Toast = { id: number; text: string };
const ToastCtx = createContext<(text: string) => void>(() => undefined);
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((text: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="toast">
            <Icon name="check" />
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

// ---------------------------------------------------------------- modal

export function Modal({
  title,
  subtitle,
  size = 'md',
  onClose,
  children,
  footer,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  size?: 'sm' | 'md' | 'mid' | 'wide';
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  // demo sizes: default 520px, .mid 720px, .wide 1020px
  const cls = { sm: 'modal sm', md: 'modal', mid: 'modal mid', wide: 'modal wide' }[size];
  return (
    <dialog
      ref={ref}
      className="overlay"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className={cls} role="document">
        <div className="m-head">
          <div className="grow">
            <h3>{title}</h3>
            {subtitle ? <div className="small muted">{subtitle}</div> : null}
          </div>
          <button type="button" className="ibtn" aria-label="Close" onClick={onClose}>
            <Icon name="x" />
          </button>
        </div>
        <div className="m-body">{children}</div>
        {footer ? <div className="m-foot">{footer}</div> : null}
      </div>
    </dialog>
  );
}

// ---------------------------------------------------------------- popover menu

export type MenuItem =
  { label: string; icon?: string; danger?: boolean; onSelect: () => void } | '-';

/** A small menu anchored to a button (demo openPop). */
export function PopMenu({
  anchor,
  items,
  onClose,
}: {
  anchor: HTMLElement;
  items: MenuItem[];
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  useEffect(() => {
    const r = anchor.getBoundingClientRect();
    const h = ref.current?.offsetHeight ?? 300;
    const w = ref.current?.offsetWidth ?? 220;
    const top = r.bottom + 6 + h > window.innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6;
    const left = Math.min(window.innerWidth - w - 8, Math.max(8, r.left));
    setPos({ top, left });
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node) && !anchor.contains(e.target as Node)) onClose();
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    window.addEventListener('scroll', onClose, true);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
      window.removeEventListener('scroll', onClose, true);
    };
  }, [anchor, onClose]);
  return (
    <div ref={ref} role="menu" className="pop" style={{ top: pos.top, left: pos.left }}>
      {items.map((it, i) =>
        it === '-' ? (
          <hr key={i} />
        ) : (
          <button
            key={i}
            type="button"
            role="menuitem"
            className={it.danger ? 'danger' : undefined}
            onClick={() => {
              onClose();
              it.onSelect();
            }}
          >
            {it.icon ? <PIcon name={it.icon} /> : null}
            {it.label}
          </button>
        ),
      )}
    </div>
  );
}

/** Copies text and tells the user. */
export function useCopy() {
  const toast = useToast();
  return (text: string, done = `Copied ${text}`) => {
    void navigator.clipboard?.writeText(text).then(() => toast(done));
  };
}
