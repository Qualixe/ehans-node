'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { MenuGroup } from '@ehans/shared';
import { DhDownIcon, DhMenuIcon } from './header-icons';

/** Demo header "All Categories": groups on the left, their collections, a promo card. */
export function HeaderCategories({ groups }: { groups: MenuGroup[] }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const group = groups[active] ?? groups[0];

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!group) return null;
  const close = () => setOpen(false);

  return (
    <div className={`dh-cat-wrap${open ? ' open' : ''}`} ref={wrapRef}>
      <button
        type="button"
        className="dh-cat-btn"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="dh-ic">
          <DhMenuIcon />
        </span>
        All Categories
        <span className="dh-chev">
          <DhDownIcon />
        </span>
      </button>
      <div className="dh-mega">
        <div className="dh-mega-list">
          {groups.map((g, i) => (
            <Link
              key={`${i}:${g.href}`}
              href={g.href}
              className={i === active ? 'active' : undefined}
              onMouseEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onClick={close}
            >
              {g.image ? <img src={g.image} alt="" loading="lazy" /> : <span className="ph" />}
              {g.title}
            </Link>
          ))}
        </div>
        <div className="dh-mega-subs">
          <h4>{group.title}</h4>
          <Link className="view-all" href={group.href} onClick={close}>
            View all →
          </Link>
          {group.links.length ? (
            <ul>
              {group.links.map((l, i) => (
                <li key={`${i}:${l.href}`}>
                  <Link href={l.href} onClick={close}>
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty">Browse every product in this category.</p>
          )}
        </div>
        <Link className="dh-mega-promo" href={group.href} onClick={close}>
          {group.image ? <img src={group.image} alt="" loading="lazy" /> : null}
          <div className="inner">
            <small>explore</small>
            <strong>{group.title}</strong>
            <span className="go">shop now →</span>
            <ul className="tick">
              <li>100% Cash on Delivery</li>
              <li>Fast home delivery</li>
            </ul>
          </div>
        </Link>
      </div>
    </div>
  );
}
