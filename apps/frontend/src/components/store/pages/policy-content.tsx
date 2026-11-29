import { type PublicPage, type PublicStoreSettings, fillStorePlaceholders } from '@ehans/shared';
import { whatsappUrl } from '@/lib/whatsapp';
// Markup from design/ehans-mart/policy.html (classes kept); the sections come from Content → Pages.
import Link from 'next/link';

const number = (i: number) => String(i + 1).padStart(2, '0');

const monthYear = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', {
    timeZone: 'Asia/Dhaka',
    month: 'long',
    year: 'numeric',
  });

/**
 * The Policies page (every live page as a numbered section, nav = in-page anchors) or, with
 * `current`, one page at /pages/<slug> (nav = links to the other pages).
 */
export function PolicyContent({
  store,
  pages,
  current,
}: {
  store: PublicStoreSettings;
  pages: PublicPage[];
  /** /pages/<slug>: show only this page */
  current?: string;
}) {
  const shown = current ? pages.filter((p) => p.slug === current) : pages;
  const updated = pages
    .map((p) => p.updatedAt)
    .sort()
    .at(-1);
  const heading = current ? shown[0]?.title : null;

  return (
    <>
      <section className="about-hero-section about-hero-compact policy-hero-section">
        <div className="container">
          <div className="about-hero-inner">
            <h1 className="about-hero-title">
              {heading ?? (
                <>
                  Our <span>Policies</span>
                </>
              )}
            </h1>
          </div>
        </div>
      </section>
      <section className="policy-section">
        <div className="container">
          <div className="policy-wrapper">
            <aside className="policy-nav">
              <p className="policy-nav-title">{current ? 'Our policies' : 'On this page'}</p>
              {updated ? (
                <p className="policy-updated">Last updated: {monthYear(updated)}</p>
              ) : null}
              <nav className="policy-nav-links" aria-label="policy sections">
                {pages.map((p, i) => (
                  <a
                    key={p.slug}
                    href={current ? `/pages/${p.slug}` : `#${p.slug}`}
                    className={`policy-nav-link${(current ? p.slug === current : i === 0) ? ' active' : ''}`}
                  >
                    <span className="policy-nav-number">{number(i)}</span> {p.title}
                  </a>
                ))}
              </nav>
              <Link href="/contact" className="policy-nav-help">
                <strong>Need help?</strong> <span>Call {store.phone}</span>
              </Link>
            </aside>
            <div className="policy-content">
              {shown.map((p) => (
                <article key={p.slug} className="policy-item" id={p.slug}>
                  <div className="policy-item-head">
                    <span className="policy-item-number">{number(pages.indexOf(p))}</span>
                    <h2 className="policy-item-title">{p.title}</h2>
                  </div>
                  {/* sanitized by the API; store details filled in (escaped) */}
                  <div
                    className="policy-item-body"
                    dangerouslySetInnerHTML={{
                      __html: fillStorePlaceholders(p.bodyHtml, store, { html: true }),
                    }}
                  />
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>
      <section className="about-cta-section policy-help-section">
        <div className="container">
          <div className="about-cta-inner">
            <div className="about-cta-content">
              <span className="about-pill">
                <i>✦</i> still have questions?
              </span>
              <h2 className="about-cta-title">
                We’re Happy <span>To Help</span>
              </h2>
              <ul className="about-cta-contact">
                <li>
                  <strong>Phone:</strong> <a href={`tel:${store.phone}`}>{store.phone}</a>
                </li>
                <li>
                  <strong>Email:</strong> <a href={`mailto:${store.email}`}>{store.email}</a>
                </li>
                <li>
                  <strong>Open:</strong> 24 hours a day, 7 days a week
                </li>
              </ul>
            </div>
            <div className="about-cta-btns">
              <Link href="/contact" className="btn about-btn-primary">
                contact us
              </Link>{' '}
              <a
                href={whatsappUrl(store)}
                className="btn about-btn-outline"
                target="_blank"
                rel="noopener"
              >
                whatsapp us
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
