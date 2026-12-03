import { connection } from 'next/server';
import { getStoreSettings } from '@/lib/store-settings';

/**
 * The browser-tab icon (Settings → Branding). Pages always link to /brand/icon; this answers with
 * a short-lived redirect to the current file, so a new icon shows up without changing any HTML.
 */
export async function GET() {
  await connection();
  const { favicon } = await getStoreSettings();
  // only our own paths (bundled assets or uploads), never an outside URL
  const target = favicon.startsWith('/') && !favicon.startsWith('//') ? favicon : '/favicon.ico';
  return new Response(null, {
    status: 302,
    headers: {
      // a relative Location: behind the proxy request.url is the container's own address
      // (0.0.0.0:3000), which the browser can't open
      Location: target,
      'Cache-Control': 'public, max-age=300',
    },
  });
}
