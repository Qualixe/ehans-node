import { FAQ_CATEGORIES, type PublicFaq, type PublicStoreSettings } from '@ehans/shared';
import { whatsappUrl } from '@/lib/whatsapp';
// Generated from design/ehans-mart/faq.html (markup kept verbatim); the questions come from Content → FAQs.
import Link from 'next/link';

/** {phone}, {email} and the delivery charges in an answer, from Settings → Store settings. */
function fillPlaceholders(text: string, store: PublicStoreSettings): string {
  const taka = (n: number) => `৳${n.toLocaleString('en-US')}`;
  return text
    .replaceAll('{phone}', store.phone)
    .replaceAll('{email}', store.email)
    .replaceAll('{delivery_inside}', taka(store.deliveryInsideDhaka))
    .replaceAll('{delivery_outside}', taka(store.deliveryOutsideDhaka));
}

export function FaqContent({ store, faqs }: { store: PublicStoreSettings; faqs: PublicFaq[] }) {
  return (
    <>
      <section className="about-hero-section about-hero-compact faq-hero-section">
        <div className="container">
          <div className="about-hero-inner">
            <h1 className="about-hero-title">
              Help <span>Center</span>
            </h1>
            <form className="faq-search" role="search">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7"></circle>
                <path d="m20 20-3.5-3.5"></path>
              </svg>{' '}
              <input
                type="search"
                className="faq-search-input"
                placeholder="Search a question… e.g. delivery charge"
                aria-label="Search FAQ"
              />{' '}
              <button type="button" className="faq-search-clear" aria-label="Clear search" hidden>
                ✕
              </button>
            </form>
          </div>
        </div>
      </section>
      <section className="faq-section">
        <div className="container">
          <div className="faq-tabs" role="tablist" aria-label="FAQ categories">
            <button type="button" className="faq-tab active" data-faq-tab="all">
              All <span className="faq-tab-count"></span>
            </button>{' '}
            <button type="button" className="faq-tab" data-faq-tab="order">
              Orders <span className="faq-tab-count"></span>
            </button>{' '}
            <button type="button" className="faq-tab" data-faq-tab="delivery">
              Delivery <span className="faq-tab-count"></span>
            </button>{' '}
            <button type="button" className="faq-tab" data-faq-tab="payment">
              Payment <span className="faq-tab-count"></span>
            </button>{' '}
            <button type="button" className="faq-tab" data-faq-tab="return">
              Return & Exchange <span className="faq-tab-count"></span>
            </button>{' '}
            <button type="button" className="faq-tab" data-faq-tab="product">
              Products <span className="faq-tab-count"></span>
            </button>
          </div>
          <div className="faq-items">
            {/* Content → FAQs (admin); the first question starts open, as in the template */}
            {faqs.map((f, i) => (
              <details key={f.id} className="faq-item" data-faq-cat={f.category} open={i === 0}>
                <summary>
                  <span className="faq-item-tag">{FAQ_CATEGORIES[f.category]}</span>
                  {f.question}
                </summary>
                <div className="faq-item-answer">
                  {fillPlaceholders(f.answer, store)
                    .split(/\n\s*\n/)
                    .map((p) => (
                      <p key={p}>{p}</p>
                    ))}
                </div>
              </details>
            ))}
            {/* no result */}
            <div className="faq-empty" hidden>
              <p className="faq-empty-title">No answer found</p>
              <p className="faq-empty-text">
                Try another word, or ask us directly — we reply fast.
              </p>
              <a
                href={whatsappUrl(store)}
                className="btn faq-empty-btn"
                target="_blank"
                rel="noopener"
              >
                ask on whatsapp
              </a>
            </div>
          </div>
        </div>
      </section>
      <section className="about-cta-section faq-help-section">
        <div className="container">
          <div className="about-cta-inner">
            <div className="about-cta-content">
              <span className="about-pill">
                <i>✦</i> still have questions?
              </span>
              <h2 className="about-cta-title">
                Talk To Our <span>Support Team</span>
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
