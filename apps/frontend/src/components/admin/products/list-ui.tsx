'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useRef, useState, useTransition } from 'react';
import { type DemoIconName, Icon } from '../demo-icon';
import { ConfirmModal } from '../panel/order-modals';
import { pageWindow } from '../pagination';

/** Product / collection thumbnail (demo .thumb). */
export function Thumb({ src, icon = 'box' }: { src: string | null; icon?: DemoIconName }) {
  return (
    <div className="thumb">
      {src ? (
        <img
          src={src}
          alt=""
          style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 8 }}
        />
      ) : (
        <Icon name={icon} />
      )}
    </div>
  );
}

/**
 * Demo search box with a clear button; submits the surrounding GET form. With `instant` the list
 * follows as you type (the form's fields, page 1, a moment after the last key).
 */
export function SearchBox({
  q,
  placeholder,
  clearHref,
  instant = false,
}: {
  q: string;
  placeholder: string;
  clearHref: string;
  instant?: boolean;
}) {
  if (instant) return <InstantSearchBox q={q} placeholder={placeholder} clearHref={clearHref} />;
  return (
    <div className="search has-x">
      <Icon name="search" />
      <input
        // a new search result page starts from its own term
        key={q}
        className="inp"
        name="q"
        defaultValue={q}
        maxLength={100}
        placeholder={placeholder}
        autoComplete="off"
      />
      {q ? (
        <Link href={clearHref} className="search-x" aria-label="Clear search" title="Clear search">
          <Icon name="x" />
        </Link>
      ) : null}
    </div>
  );
}

function InstantSearchBox({
  q,
  placeholder,
  clearHref,
}: {
  q: string;
  placeholder: string;
  clearHref: string;
}) {
  const router = useRouter();
  const [text, setText] = useState(q);
  const [, startTransition] = useTransition();
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const follow = (input: HTMLInputElement) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const form = input.form;
      if (!form) return;
      const params = new URLSearchParams();
      for (const [k, v] of new FormData(form)) {
        if (typeof v === 'string' && v.trim() && k !== 'page') params.set(k, v.trim());
      }
      const path = form.getAttribute('action') || window.location.pathname;
      startTransition(() => router.replace(params.size ? `${path}?${params}` : path));
    }, 300);
  };

  return (
    <div className="search has-x">
      <Icon name="search" />
      <input
        className="inp"
        name="q"
        value={text}
        maxLength={100}
        placeholder={placeholder}
        autoComplete="off"
        onChange={(e) => {
          setText(e.target.value);
          follow(e.currentTarget);
        }}
      />
      {text ? (
        <Link
          href={clearHref}
          className="search-x"
          aria-label="Clear search"
          title="Clear search"
          onClick={() => {
            window.clearTimeout(timer.current);
            setText('');
          }}
        >
          <Icon name="x" />
        </Link>
      ) : null}
    </div>
  );
}

/** Asks first, then runs a server action that shows its own message. */
export function RemoveButton({
  action,
  title,
  text,
}: {
  action: () => Promise<void>;
  title: string;
  text: string;
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <>
      <button
        type="button"
        className="ibtn red"
        title="Delete"
        aria-label="Delete"
        disabled={pending}
        onClick={() => setOpen(true)}
      >
        <Icon name="trash" />
      </button>
      {open ? (
        <ConfirmModal
          title={title}
          text={text}
          confirm="Delete"
          danger
          onClose={() => setOpen(false)}
          onConfirm={() => {
            // close first: the action redirects back to the list
            setOpen(false);
            start(() => action());
          }}
        />
      ) : null}
    </>
  );
}

/** A whole row's filter select: changing it opens the filtered list. */
export function FilterSelect({
  name,
  value,
  basePath,
  query,
  label,
  children,
}: {
  name: string;
  value: string;
  basePath: string;
  query: Record<string, string>;
  label: string;
  children: ReactNode;
}) {
  const router = useRouter();
  return (
    <select
      className="inp"
      aria-label={label}
      value={value}
      onChange={(e) => {
        const params = new URLSearchParams(query);
        if (e.target.value) params.set(name, e.target.value);
        else params.delete(name);
        const qs = params.toString();
        router.push(qs ? `${basePath}?${qs}` : basePath);
      }}
    >
      {children}
    </select>
  );
}

/** Page links under a list, in the demo's buttons. */
export function Pager({
  page,
  pageSize,
  total,
  totalPages,
  basePath,
  query,
}: {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  basePath: string;
  query: Record<string, string>;
}) {
  if (totalPages <= 1) return null;
  const href = (p: number) => {
    const params = new URLSearchParams(query);
    if (p > 1) params.set('page', String(p));
    const qs = params.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };
  return (
    <nav
      className="row wrap"
      aria-label="Pagination"
      style={{ justifyContent: 'space-between', marginTop: 14, gap: 10 }}
    >
      <span className="small muted">
        Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}
      </span>
      <div className="row" style={{ gap: 5 }}>
        {page > 1 ? (
          <Link className="btn sm" rel="prev" href={href(page - 1)}>
            Prev
          </Link>
        ) : null}
        {pageWindow(page, totalPages).map((p, i) =>
          p === '...' ? (
            <span key={`gap-${i}`} className="muted">
              …
            </span>
          ) : (
            <Link
              key={p}
              className={`btn sm${p === page ? ' primary' : ''}`}
              aria-current={p === page ? 'page' : undefined}
              href={href(p)}
            >
              {p}
            </Link>
          ),
        )}
        {page < totalPages ? (
          <Link className="btn sm" rel="next" href={href(page + 1)}>
            Next
          </Link>
        ) : null}
      </div>
    </nav>
  );
}
