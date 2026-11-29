import { connection } from 'next/server';
import { getStoreSettings } from '@/lib/store-settings';

/**
 * The browser-tab icon (Settings → Branding). Pages always link to /brand/icon; this answers with
 * a short-lived redirect to the current file, so a new icon shows up without changing any HTML.
 */
export async function GET(request: Request) {
  await connection();
  const { favicon } = await getStoreSettings();
  // only our own paths (bundled assets or uploads), never an outside URL
  const target = favicon.startsWith('/') && !favicon.startsWith('//') ? favicon : '/favicon.ico';
  return new Response(null, {
    status: 302,
    headers: {
      Location: new URL(target, request.url).toString(),
      'Cache-Control': 'public, max-age=300',
    },
  });
}
