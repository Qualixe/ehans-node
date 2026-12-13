'use client';

import type { StoreMenu } from '@ehans/shared';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useCart } from '../providers/cart-store';
import { useStoreSettings } from '../providers/store-settings';
import { useStoreUi } from '../providers/store-ui';
import { HeaderCategories } from './header-categories';
import {
  DhCartIcon,
  DhMenuIcon,
  DhPhoneIcon,
  DhSearchIcon,
  DhUserIcon,
  hotlineText,
} from './header-icons';
import { HeaderSearch } from './header-search';

/** Marks the current collection's nav link (must render inside <Suspense>). */
export function HeaderForRoute(props: { popups: ReactNode; logo: string; menu: StoreMenu }) {
  return <Header {...props} pathname={usePathname()} />;
}

/**
 * The client's demo header, fixed at the top on every page: logo, search with suggestions,
 * hotline / account / cart; then All Categories, the nav links and "Hotline · 24/7".
 * Phones: menu, logo, call, search (opens a search row) and cart. Styles: `.dh` in
 * styles/store/ehans-additions.css. The mobile menu and search popup come in as `popups`.
 */
export function Header({
  popups,
  logo,
  menu,
  pathname = null,
}: {
  popups: ReactNode;
  /** Settings → Branding */
  logo: string;
  /** Content → Menu */
  menu: StoreMenu;
  pathname?: string | null;
}) {
  const store = useStoreSettings();
  const { openMobileMenu, openCart } = useStoreUi();
  const { count } = useCart();
  const headerRef = useRef<HTMLElement>(null);
  const [mobileSearch, setMobileSearch] = useState(false);
  // a new page closes the phone search
  const [searchPath, setSearchPath] = useState(pathname);
  if (searchPath !== pathname) {
    setSearchPath(pathname);
    setMobileSearch(false);
  }
  // a tap outside it (or Escape) closes it too, so the next tap on the icon opens it again
  useEffect(() => {
    if (!mobileSearch) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (!t?.closest('.dh-mobile-search, .dh-search-toggle')) setMobileSearch(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileSearch(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [mobileSearch]);
  const tel = `tel:${store.phone.replace(/[\s-]/g, '')}`;
  const hotline = hotlineText(store.phone);

  // fixed header: reserve its height above the page (also set before paint by StoreChrome)
  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    // body has `transition: all 2s` in main.css; the padding must apply at once
    document.body.style.transition = 'all ease 2s, padding-top 0s';
    const setSize = () => {
      document.documentElement.style.setProperty('--header-h', `${header.offsetHeight}px`);
      document.body.style.paddingTop = `${header.offsetHeight}px`;
    };
    setSize();
    const observer = new ResizeObserver(setSize);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  return (
    <header ref={headerRef} className="dh">
      <div className="dh-container">
        <div className="dh-top">
          <button
            type="button"
            className="dh-icon dh-menu-toggle"
            aria-label="Open menu"
            onClick={(e) => {
              e.stopPropagation();
              openMobileMenu();
            }}
          >
            <DhMenuIcon />
          </button>
          <Link href="/" className="dh-logo">
            <img src={logo} alt={store.name} />
          </Link>
          <HeaderSearch
            placeholder={menu.searchHints[0] ?? 'Search products'}
            hints={menu.searchHints}
          />
          <div className="dh-icons">
            <a className="dh-icon dh-hotline-m" href={tel} aria-label={`Call hotline ${hotline}`}>
              <DhPhoneIcon />
            </a>
            <button
              type="button"
              className="dh-icon dh-search-toggle"
              aria-label="Search"
              aria-expanded={mobileSearch}
              onClick={() => setMobileSearch((s) => !s)}
            >
              <DhSearchIcon />
            </button>
            <Link href="/account" className="dh-icon dh-account" aria-label="Account">
              <DhUserIcon />
            </Link>
            <button
              type="button"
              className="dh-icon dh-cart cart-drawer-open"
              aria-label="Cart"
              onClick={(e) => {
                e.stopPropagation();
                openCart();
              }}
            >
              <DhCartIcon />
              <span className="dh-cart-count">{count}</span>
            </button>
          </div>
        </div>
        {mobileSearch ? (
          <div className="dh-mobile-search">
            <HeaderSearch
              placeholder="Search products"
              autoFocus
              onDone={() => setMobileSearch(false)}
            />
          </div>
        ) : null}
        <nav className="dh-nav" aria-label="Main">
          <HeaderCategories groups={menu.groups} />
          <div className="dh-nav-links">
            {menu.headerLinks.map((link, i) => (
              <Link
                key={`${i}:${link.href}`}
                href={link.href}
                className={pathname === link.href ? 'active' : undefined}
              >
                {link.label}
              </Link>
            ))}
          </div>
          <a className="dh-hotline" href={tel} aria-label={`Call our hotline ${hotline}`}>
            <span className="dh-hl-ic">
              <DhPhoneIcon />
            </span>
            <span className="dh-hl-tx">
              <small>Hotline · 24/7</small>
              <b>{hotline}</b>
            </span>
          </a>
        </nav>
      </div>
      {popups}
    </header>
  );
}
