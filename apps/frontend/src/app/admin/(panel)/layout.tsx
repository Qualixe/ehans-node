import type { AdminNavigation } from '@ehans/shared';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { AdminShell } from '@/components/admin/admin-shell';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { readFlash } from '@/lib/admin/flash';
import { getStoreSettings } from '@/lib/store-settings';
import { StoreSettingsSync } from '@/components/store/providers/store-settings';
import { buildMenu, visibleMenu } from '@/lib/admin/menu';

// Every admin screen reads the session (and redirects without one), so the panel can't have a
// prerendered instant shell; opt out of instant-navigation validation (Next 16 auth guide).
export const instant = false;

/** Signed-in chrome: the session is read at request time, so it streams in behind Suspense. */
async function Chrome({ children }: { children: React.ReactNode }) {
  // request time first: the store settings are a short-lived cache, which may not run while
  // Next.js prerenders the shell (it would loop the dev overlay on "Date.now() while prerendering")
  await connection();
  const [user, navigation, flash, store] = await Promise.all([
    getCurrentAdmin(),
    adminApi<AdminNavigation>('/navigation'),
    readFlash(),
    getStoreSettings(),
  ]);
  return (
    <AdminShell
      user={user}
      navigation={navigation}
      flash={flash}
      menu={visibleMenu(buildMenu(navigation.counts), user)}
    >
      {/* delivery charges etc. for the order forms (Settings → Store settings) */}
      <StoreSettingsSync value={store} />
      {children}
    </AdminShell>
  );
}

/** Static shell shown while the session and menu load (same geometry as the real chrome). */
function ShellFallback() {
  return (
    <div className="ehd admin-ui" aria-busy="true">
      <div className="app">
        <aside className="side">
          <div className="logo">
            <div className="logo-mark">E</div>
            <div>
              <b>Ehans Mart</b>
              <small>ইহান্স মার্ট · Admin</small>
            </div>
          </div>
        </aside>
        <div className="main">
          <header className="top" style={{ minHeight: 64 }}></header>
          <main className="content is-loading"></main>
        </div>
      </div>
    </div>
  );
}

export default function PanelLayout({ children }: LayoutProps<'/admin'>) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <Chrome>{children}</Chrome>
    </Suspense>
  );
}
