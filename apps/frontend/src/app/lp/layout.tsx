import '@/styles/landing.css';
import { TrackingScripts } from '@/components/store/tracking/tracking-scripts';

/** <body class="lpd-body">, set while the HTML parses (no flash of the browser's body margin). */
const BODY_CLASS = `document.body.classList.add('lpd-body')`;

/**
 * Landing pages (/lp/<slug>): the client's landing design (styles/landing.css, scoped under
 * .lpd), not the shop theme; the shop's pixels still load (the pages are for ads).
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
