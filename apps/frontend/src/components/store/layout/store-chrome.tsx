import { DEFAULT_FOOTER, DEFAULT_STORE_MENU, type StoreMenu } from '@ehans/shared';
import { connection } from 'next/server';
import { type ReactNode, Suspense } from 'react';
import { getFooterContent, getStoreMenu } from '@/lib/content';
import { STORE_DEFAULTS, WithStoreSettings, getStoreSettings } from '@/lib/store-settings';
import { StoreSettingsSync } from '../providers/store-settings';
import { CartDrawer } from './cart-drawer';
import { Footer } from './footer';
import { Header, HeaderForRoute } from './header';
import { SideCart } from './side-cart';
import { WhatsappFloat } from './whatsapp-float';
import { MobileMenu } from './mobile-menu';
import { SearchBar } from './search-bar';
import { QuickView } from '../quick-view';
import { TrackingScripts } from '../tracking/tracking-scripts';

/** Reserves the fixed header's height before first paint, run inline while the HTML parses. */
const RESERVE_HEADER_SPACE = `(function(){var h=document.querySelector('.dh');if(!h)return;var r=document.documentElement,b=document.body,hh=h.offsetHeight;r.style.setProperty('--header-h',hh+'px');b.style.transition='all ease 2s, padding-top 0s';b.style.paddingTop=hh+'px';})();`;

/** Footer with Store settings (contact, logo) and Content → Footer (about text, link columns). */
async function SavedFooter() {
  await connection();
  const [store, footer] = await Promise.all([getStoreSettings(), getFooterContent()]);
  return (
    <>
      <Footer store={store} footer={footer} />
      <StoreSettingsSync value={store} />
    </>
  );
}

async function LoadMenu({ render }: { render: (menu: StoreMenu) => ReactNode }) {
  await connection();
  return render(await getStoreMenu());
}

/** Content → Menu: the static shell uses the launch menu, the request streams in the saved one. */
function WithStoreMenu({ render }: { render: (menu: StoreMenu) => ReactNode }) {
  return (
    <Suspense fallback={render(DEFAULT_STORE_MENU)}>
      <LoadMenu render={render} />
    </Suspense>
  );
}

/** The header with its search popup and phone menu, from Branding (logo) and Content → Menu. */
function StoreHeader({ logo, menu }: { logo: string; menu: StoreMenu }) {
  const popups = (
    <>
      <SearchBar popularSearches={menu.popularSearches} searchCategories={menu.searchCategories} />
      <MobileMenu groups={menu.groups} />
    </>
  );
  // the active nav link depends on the URL; the static shell renders none
  return (
    <Suspense fallback={<Header popups={popups} logo={logo} menu={menu} />}>
      <HeaderForRoute popups={popups} logo={logo} menu={menu} />
    </Suspense>
  );
}

/** Header + page + cart drawer + footer, as on the live ehansmart.com theme (no announce bar or app menu). */
export function StoreChrome({ children }: { children: React.ReactNode }) {
  return (
    <>
      <WithStoreSettings
        render={({ logo }) => (
          <WithStoreMenu render={(menu) => <StoreHeader logo={logo} menu={menu} />} />
        )}
      />
      {/* Reserve space for the fixed header before first paint (no layout jump).
          The Header effect keeps it in sync afterwards (resize, variant changes). */}
      <script dangerouslySetInnerHTML={{ __html: RESERVE_HEADER_SPACE }} />
      <main>
        {children}
        <QuickView />
        <CartDrawer />
        {/* demo floating cart tab (right edge); reads the URL */}
        <Suspense fallback={null}>
          <SideCart />
        </Suspense>
        {/* demo round WhatsApp button (bottom right) */}
        <WhatsappFloat />
      </main>
      {/* the static shell shows the launch footer while the saved one loads */}
      <Suspense
        fallback={
          <>
            <Footer store={STORE_DEFAULTS} footer={DEFAULT_FOOTER} />
            <StoreSettingsSync value={STORE_DEFAULTS} />
          </>
        }
      >
        <SavedFooter />
      </Suspense>
      {/* Marketing → Pixels & tracking */}
      <TrackingScripts />
    </>
  );
}
