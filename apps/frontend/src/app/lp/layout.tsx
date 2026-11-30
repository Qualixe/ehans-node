import '@/styles/admin-fonts.css';
import '@/styles/landing.css';
import { TrackingScripts } from '@/components/store/tracking/tracking-scripts';

/** The template's <body class="lp">, set while the HTML parses (no flash of unstyled page). */
const BODY_CLASS = `document.body.classList.add('lp')`;

/**
 * Landing pages (/lp/<slug>): their own template and stylesheet (styles/landing.css), not the
 * shop theme; the shop's pixels still load (the pages are for ads).
 */
export default function LandingLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: BODY_CLASS }} />
      {children}
      {/* Marketing → Pixels & tracking */}
      <TrackingScripts />
    </>
  );
}
