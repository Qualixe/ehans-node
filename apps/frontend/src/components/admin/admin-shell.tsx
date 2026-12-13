'use client';

import type { AdminNavigation, AdminUser } from '@ehans/shared';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { signOut } from '@/lib/admin/actions';
import { pollNavigation } from '@/app/admin/(panel)/navigation-actions';
import { activeChild, activeItem, buildMenu, visibleMenu } from '@/lib/admin/menu';
import type { FlashMessage } from '@/lib/admin/flash';
import { Flash } from './feedback';
import { Icon } from './demo-icon';
import { NotificationBell } from './notification-bell';
import { FaceAvatar } from './cartoon-face';

const LOGO = '/assets/live/brand/ehans-mart-logo.webp';

/** Saves a root class (theme, collapsed sidebar) the layout restores before first paint. */
function setRootClass(name: string, on: boolean, storageKey: string, value: string) {
  document.documentElement.classList.toggle(name, on);
  try {
    localStorage.setItem(storageKey, value);
  } catch {
    /* storage unavailable */
  }
}

/** The signed-in admin's avatar: their photo (My account), else the demo's cartoon face. */
export function ShellAvatar({
  name,
  src,
  size = 32,
}: {
  name: string;
  src?: string | null;
  size?: number;
}) {
  return <FaceAvatar name={name} src={src} size={size} />;
}

/** Sidebar top: the store logo (Settings → Branding); its icon when the sidebar is a rail. */
export function SideLogo({ logo = LOGO, name = 'Ehans Mart' }: { logo?: string; name?: string }) {
  return (
    <Link href="/admin" className="logo" aria-label={`${name} admin`}>
      <img className="logo-full" src={logo} alt={name} />
      <img className="logo-icon" src="/brand/icon" alt="" />
    </Link>
  );
}

/** Account menu under the sidebar footer (demo .pop). */
function AccountMenu({ user }: { user: AdminUser }) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState({ left: 0, bottom: 0 });
  const ref = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const [menuPath, setMenuPath] = useState(pathname);
  if (menuPath !== pathname) {
    // a link in the menu (My account) moved to another page: close it
    setMenuPath(pathname);
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    // Clicks inside the menu must not close it: closing removes the Sign out form before the
    // browser submits it, so signing out did nothing.
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent) {
        if (e.key === 'Escape') setOpen(false);
        return;
      }
      const target = e.target as Node;
      if (!ref.current?.contains(target) && !menu.current?.contains(target)) setOpen(false);
    };
    document.addEventListener('click', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('click', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);
  return (
    <>
      <button
        ref={ref}
        type="button"
        className="side-foot"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          const r = ref.current!.getBoundingClientRect();
          setAt({ left: r.left + 10, bottom: window.innerHeight - r.top + 6 });
          setOpen((o) => !o);
        }}
      >
        <ShellAvatar name={user.name} src={user.avatar} />
        <div style={{ textAlign: 'left' }}>
          <b>{user.name}</b>
          <br />
          <small>{user.role === 'owner' ? 'Owner' : 'Staff'} · signed in</small>
        </div>
      </button>
      {open ? (
        <div ref={menu} className="pop" role="menu" style={{ left: at.left, bottom: at.bottom }}>
          <Link href="/admin/account" role="menuitem" className="pop-link">
            <Icon name="gear" />
            My account
          </Link>
          <a href="/" target="_blank" rel="noopener" role="menuitem" className="pop-link">
            <Icon name="globe" />
            View storefront
          </a>
          <hr />
          <form action={signOut}>
            <button type="submit" role="menuitem" className="danger">
              <Icon name="undo" />
              Sign out
            </button>
          </form>
        </div>
      ) : null}
    </>
  );
}

/** The admin chrome: the Order Panel demo's sidebar, topbar and content area. */
export function AdminShell({
  user,
  navigation,
  readOnly = false,
  flash = null,
  logo = LOGO,
  storeName = 'Ehans Mart',
  children,
}: {
  user: AdminUser;
  navigation: AdminNavigation;
  /** Settings → Branding logo (the icon is served at /brand/icon) */
  logo?: string;
  storeName?: string;
  readOnly?: boolean;
  flash?: FlashMessage | null;
  children: ReactNode;
}) {
  const pathname = usePathname();
  // sidebar counts and the bell, kept up to date while the tab is open (no page reload)
  const [live, setLive] = useState(navigation);
  const [lastNav, setLastNav] = useState(navigation);
  if (lastNav !== navigation) {
    // a navigation re-rendered the layout with fresh numbers
    setLastNav(navigation);
    setLive(navigation);
  }
  useEffect(() => {
    let stopped = false;
    const check = async () => {
      if (document.hidden) return;
      const next = await pollNavigation();
      if (next && !stopped) setLive(next);
    };
    const t = window.setInterval(check, 15_000);
    const onVisible = () => {
      if (!document.hidden) void check();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopped = true;
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  const menu = useMemo(() => visibleMenu(buildMenu(live.counts), user), [live.counts, user]);
  const [sideOpen, setSideOpen] = useState(false);
  const [lastPath, setLastPath] = useState(pathname);
  // close the mobile menu after navigating
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setSideOpen(false);
  }
  const current = activeItem(menu, pathname);
  const tab = current?.children ? activeChild(current.children, pathname) : undefined;
  const canPos = menu.some((m) => m.href === '/admin/pos');

  let group = '';
  const nav: ReactNode[] = [];
  for (const item of menu) {
    if (item.group !== group) {
      group = item.group;
      nav.push(
        <div key={`g-${group}`} className="nav-label">
          {group}
        </div>,
      );
    }
    nav.push(
      <Link
        key={item.href}
        href={item.href}
        className={item === current ? 'on' : ''}
        title={item.label}
        aria-current={item === current ? 'page' : undefined}
      >
        <Icon name={item.icon} />
        <span>{item.label}</span>
        {item.badge ? (
          <span className={item.badgeSoft ? 'cnt soft' : 'cnt'}>{item.badge}</span>
        ) : null}
      </Link>,
    );
  }

  return (
    <div className="ehd admin-ui">
      <div className="app">
        <aside className={sideOpen ? 'side open' : 'side'} id="side">
          <SideLogo logo={logo} name={storeName} />
          <nav className="nav" aria-label="Admin">
            {nav}
          </nav>
          <AccountMenu user={user} />
        </aside>
        <div className="main">
          <header className="top">
            <button
              type="button"
              className="ibtn menu-btn"
              aria-label="Show or hide the menu"
              title="Show or hide the menu"
              onClick={() => {
                if (window.innerWidth <= 900) {
                  setSideOpen((o) => !o);
                  return;
                }
                const rail = !document.documentElement.classList.contains('sidebar-collapsed');
                setRootClass(
                  'sidebar-collapsed',
                  rail,
                  'admin.sidebar',
                  rail ? 'collapsed' : 'expanded',
                );
              }}
            >
              <Icon name="menu" />
            </button>
            <div>
              <h1>{current?.label ?? 'Admin'}</h1>
              <div className="sub">{current?.subtitle ?? ''}</div>
            </div>
            {/* page notices (HeaderNotice) are shown here */}
            <div className="grow top-slot" id="admin-top-slot"></div>
            {/* the storefront in a new tab (plain <a>: it leaves the admin) */}
            <a
              className="ibtn"
              href="/"
              target="_blank"
              rel="noopener"
              aria-label="Open the website in a new tab"
              title="Open the website"
            >
              <Icon name="globe" />
            </a>
            <NotificationBell userId={user.id} items={live.notifications} />
            <button
              type="button"
              className="ibtn"
              aria-label="Switch light or dark mode"
              title="Switch light or dark mode"
              onClick={() => {
                const dark = !document.documentElement.classList.contains('dark');
                setRootClass('dark', dark, 'admin.theme', dark ? 'dark' : 'light');
              }}
            >
              <Icon name="moon" />
            </button>
            {canPos ? (
              <Link className="btn primary" href="/admin/pos">
                <Icon name="plus" />
                <span>Manual order</span>
              </Link>
            ) : null}
          </header>
          <main
            className="content"
            data-readonly={readOnly ? '' : undefined}
            onClick={sideOpen ? () => setSideOpen(false) : undefined}
          >
            {current?.children && current.children.length > 1 ? (
              <div className="tabs tabs-wrap">
                {current.children.map((c) => (
                  <Link
                    key={c.href}
                    href={c.href}
                    className={c.href === tab?.href ? 'on' : ''}
                    aria-current={c.href === tab?.href ? 'page' : undefined}
                  >
                    {c.label}
                  </Link>
                ))}
              </div>
            ) : null}
            {children}
          </main>
        </div>
      </div>
      <Flash message={flash} />
    </div>
  );
}

export { LOGO as ADMIN_LOGO };
