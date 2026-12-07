import { DEFAULT_FOOTER } from '@ehans/shared';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { getFooterContent } from '@/lib/content';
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

/** Header + page + cart drawer + footer, as on the live ehansmart.com theme (no announce bar or app menu). */
export function StoreChrome({ children }: { children: React.ReactNode }) {
  const headerPopups = (
    <>
      <SearchBar />
      <MobileMenu />
    </>
  );
  return (
    <>
      {/* the active nav link depends on the URL; the static shell renders none */}
      <WithStoreSettings
        render={({ logo }) => (
          <Suspense fallback={<Header popups={headerPopups} logo={logo} />}>
            <HeaderForRoute popups={headerPopups} logo={logo} />
          </Suspense>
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
