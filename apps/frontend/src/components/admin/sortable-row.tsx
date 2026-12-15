'use client';

import { type ReactNode, useRef, useState } from 'react';
import { AdminIcon } from './icon';

/** Moves the item at `from` so it ends up at `to`. */
export function reorder<T>(list: T[], from: number, to: number): T[] {
  if (from === to || to < 0 || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
}

/** The row being dragged (one at a time); rows only accept drops from their own list. */
let dragging: { list: string; index: number } | null = null;

/**
 * One draggable line (Shopify navigation style): ⋮⋮ handle, the row's fields, a delete button.
 * Drag by the handle (mouse / touch-pad), or focus the handle and use ↑ ↓.
 */
export function SortableRow({
  list,
  index,
  count,
  what,
  readOnly,
  onMove,
  onRemove,
  children,
}: {
  /** id of the list, so a row can't be dropped into another list */
  list: string;
  index: number;
  count: number;
  what: string;
  readOnly: boolean;
  onMove: (from: number, to: number) => void;
  onRemove: () => void;
  children: ReactNode;
}) {
  const [armed, setArmed] = useState(false);
  const [drop, setDrop] = useState<'before' | 'after' | null>(null);
  const row = useRef<HTMLDivElement>(null);
  const side = (y: number) => {
    const r = row.current?.getBoundingClientRect();
    return r && y > r.top + r.height / 2 ? 'after' : 'before';
  };
  return (
    <div
      ref={row}
      draggable={armed}
      onDragStart={(e) => {
        dragging = { list, index };
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', what);
      }}
      onDragEnd={() => {
        dragging = null;
        setArmed(false);
        setDrop(null);
      }}
      onDragOver={(e) => {
        if (dragging?.list !== list || dragging.index === index) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        setDrop(side(e.clientY));
      }}
      onDragLeave={() => setDrop(null)}
      onDrop={(e) => {
        e.preventDefault();
        setDrop(null);
        if (dragging?.list !== list) return;
        const from = dragging.index;
        let to = side(e.clientY) === 'after' ? index + 1 : index;
        if (from < to) to -= 1;
        onMove(from, to);
        dragging = null;
      }}
      className={`relative flex items-center gap-2 rounded-lg bg-ink-900 px-2 py-1.5 ring-1 ring-ink-600 ${
        armed ? 'opacity-60' : ''
      }`}
    >
      {drop ? (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-1 h-0.5 rounded bg-blue-500 ${
            drop === 'before' ? '-top-[5px]' : '-bottom-[5px]'
          }`}
        />
      ) : null}
      {readOnly ? null : (
        <button
          type="button"
          className="grid h-8 w-5 shrink-0 cursor-grab place-items-center rounded text-slate-400 hover:bg-ink-700 hover:text-fg active:cursor-grabbing"
          title="Drag to reorder (or ↑ ↓)"
          aria-label={`Move ${what} ${index + 1} of ${count} (arrow keys)`}
          onPointerDown={() => setArmed(true)}
          onPointerUp={() => setArmed(false)}
          onKeyDown={(e) => {
            const by = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
            if (!by) return;
            e.preventDefault();
            onMove(index, index + by);
          }}
        >
          <svg viewBox="0 0 10 16" width="10" height="16" fill="currentColor" aria-hidden="true">
            <circle cx="2.5" cy="3" r="1.4" />
            <circle cx="7.5" cy="3" r="1.4" />
            <circle cx="2.5" cy="8" r="1.4" />
            <circle cx="7.5" cy="8" r="1.4" />
            <circle cx="2.5" cy="13" r="1.4" />
            <circle cx="7.5" cy="13" r="1.4" />
          </svg>
        </button>
      )}
      {children}
      {readOnly ? null : (
        <button
          type="button"
          className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-ink-700 hover:text-red-400"
          title={`Remove ${what}`}
          aria-label={`Remove ${what} ${index + 1}`}
          onClick={onRemove}
        >
          <AdminIcon name="trash" className="size-4" />
        </button>
      )}
    </div>
  );
}
