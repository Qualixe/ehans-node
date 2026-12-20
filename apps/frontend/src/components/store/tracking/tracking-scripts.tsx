import {
  CLARITY_ID,
  FACEBOOK_PIXEL_ID,
  GOOGLE_TAG_ID,
  GTM_ID,
  TIKTOK_PIXEL_ID,
  type PublicTrackingSettings,
} from '@ehans/shared';
import Script from 'next/script';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { preconnect } from 'react-dom';
import { getTrackingSettings } from '@/lib/store-settings';
import { PixelPageViews } from './pixel-page-views';

/**
 * Meta's official base snippet, run at most once per page (the inline copy in the HTML and the
 * next/script copy can both reach it), with the first PageView.
 */
const metaBoot = (id: string) =>
  `if(!window.__ehansMeta){window.__ehansMeta=1;!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${id}');fbq('track','PageView');}`;

/**
 * The official base snippets of each pixel (Meta, Google tag, TikTok, GTM, Clarity). IDs are
 * re-checked against their format before they go into a script.
 *
 * Meta starts from an inline <script> in the HTML, so it runs while the page is still loading
 * (a plain HTML site's timing): next/script's afterInteractive waits for the whole app to load
 * (6–24 s on a slow phone), and visitors who left before that were never counted. The
 * afterInteractive copy stays for pages React adds without a full load (e.g. shop → landing page).
 */
function Pixels({ ids }: { ids: PublicTrackingSettings }) {
  const facebook =
    ids.facebookPixelId && FACEBOOK_PIXEL_ID.test(ids.facebookPixelId) ? ids.facebookPixelId : null;
  const google = ids.googleTagId && GOOGLE_TAG_ID.test(ids.googleTagId) ? ids.googleTagId : null;
  const tiktok =
    ids.tiktokPixelId && TIKTOK_PIXEL_ID.test(ids.tiktokPixelId) ? ids.tiktokPixelId : null;
  const gtm = ids.gtmId && GTM_ID.test(ids.gtmId) ? ids.gtmId : null;
  const clarity = ids.clarityId && CLARITY_ID.test(ids.clarityId) ? ids.clarityId : null;
  if (!facebook && !google && !tiktok && !gtm && !clarity) return null;

  const flags = JSON.stringify({
    facebook: !!facebook,
    google: !!google,
    tiktok: !!tiktok,
    // Marketing → Tracking event delay: the server sends Meta's Purchase later
    metaPurchaseDelayed: !!facebook && ids.metaPurchaseDelayed,
  });
  // the browser opens the connection to Facebook while the page is still arriving
  if (facebook) preconnect('https://connect.facebook.net');
  const early = `window.__ehansPixels=${flags};${facebook ? metaBoot(facebook) : ''}`;
  return (
    <>
      {/* runs as soon as the browser reads it (an inline script in the server HTML) */}
      <script dangerouslySetInnerHTML={{ __html: early }} />
      <Script id="ehans-pixels" strategy="afterInteractive">
        {`window.__ehansPixels=${flags};`}
      </Script>
      {facebook ? (
        <Script id="meta-pixel" strategy="afterInteractive">
          {metaBoot(facebook)}
        </Script>
      ) : null}
      {google ? (
        <>
          <Script
            id="google-tag-src"
            src={`https://www.googletagmanager.com/gtag/js?id=${google}`}
            strategy="afterInteractive"
          />
          <Script id="google-tag" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];window.gtag=function(){dataLayer.push(arguments);};gtag('js',new Date());gtag('config','${google}');`}
          </Script>
        </>
      ) : null}
      {tiktok ? (
        <Script id="tiktok-pixel" strategy="afterInteractive">
          {`!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie","holdConsent","revokeConsent","grantConsent"],ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e},ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=r,ttq._t=ttq._t||{},ttq._t[e]=+new Date,ttq._o=ttq._o||{},ttq._o[e]=n||{};n=d.createElement("script");n.type="text/javascript",n.async=!0,n.src=r+"?sdkid="+e+"&lib="+t;e=d.getElementsByTagName("script")[0];e.parentNode.insertBefore(n,e)};ttq.load('${tiktok}');ttq.page();}(window,document,'ttq');`}
        </Script>
      ) : null}
      {gtm ? (
        <Script id="google-tag-manager" strategy="afterInteractive">
          {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${gtm}');`}
        </Script>
      ) : null}
      {clarity ? (
        <Script id="microsoft-clarity" strategy="afterInteractive">
          {`(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script","${clarity}");`}
        </Script>
      ) : null}
      <PixelPageViews />
    </>
  );
}

async function Load() {
  await connection();
  return <Pixels ids={await getTrackingSettings()} />;
}

/** Marketing → Pixels & tracking on every storefront page (nothing renders when no pixel is set). */
export function TrackingScripts() {
  return (
    <Suspense fallback={null}>
      <Load />
    </Suspense>
  );
}
