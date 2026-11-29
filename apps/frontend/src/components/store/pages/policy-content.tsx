import type { PublicStoreSettings } from '@ehans/shared';
import { whatsappUrl } from '@/lib/whatsapp';
// Generated from design/ehans-mart/policy.html (markup kept verbatim). Edit freely.
import Link from 'next/link';

export function PolicyContent({ store }: { store: PublicStoreSettings }) {
  return (
    <>
      <section className="about-hero-section about-hero-compact policy-hero-section">
        <div className="container">
          <div className="about-hero-inner">
            <h1 className="about-hero-title">
              Our <span>Policies</span>
            </h1>
          </div>
        </div>
      </section>
      <section className="policy-section">
        <div className="container">
          <div className="policy-wrapper">
            <aside className="policy-nav">
              <p className="policy-nav-title">On this page</p>
              <p className="policy-updated">Last updated: October 2026</p>
              <nav className="policy-nav-links" aria-label="policy sections">
                <a href="#shipping" className="policy-nav-link active">
                  <span className="policy-nav-number">01</span> Shipping & Delivery
                </a>{' '}
                <a href="#refund" className="policy-nav-link">
                  <span className="policy-nav-number">02</span> Return & Refund
                </a>{' '}
                <a href="#exchange" className="policy-nav-link">
                  <span className="policy-nav-number">03</span> Exchange Policy
                </a>{' '}
                <a href="#privacy" className="policy-nav-link">
                  <span className="policy-nav-number">04</span> Privacy Policy
                </a>{' '}
                <a href="#terms" className="policy-nav-link">
                  <span className="policy-nav-number">05</span> Terms of Service
                </a>
              </nav>
              <Link href="/contact" className="policy-nav-help">
                <strong>Need help?</strong> <span>Call {store.phone}</span>
              </Link>
            </aside>
            <div className="policy-content">
              <article className="policy-item" id="shipping">
                <div className="policy-item-head">
                  <span className="policy-item-number">01</span>
                  <h2 className="policy-item-title">Shipping & Delivery</h2>
                </div>
                <p>
                  We deliver all over Bangladesh through trusted courier partners. Every order is
                  confirmed by phone before it is shipped.
                </p>
                <div className="policy-table">
                  <div className="policy-table-row policy-table-head">
                    <span>Area</span>
                    <span>Delivery time</span>
                    <span>Charge</span>
                  </div>
                  <div className="policy-table-row">
                    <span>Inside Dhaka</span>
                    <span>1–2 days</span>
                    <span>Tk 80</span>
                  </div>
                  <div className="policy-table-row">
                    <span>Outside Dhaka</span>
                    <span>2–4 days</span>
                    <span>Tk 130</span>
                  </div>
                </div>
                <ul>
                  <li>Delivery time starts after your order is confirmed by phone.</li>
                  <li>Some bundle offers (for example “Buy 3”) include free delivery.</li>
                  <li>
                    Delays can happen during public holidays, Eid, bad weather or courier issues —
                    we will keep you informed.
                  </li>
                  <li>Please check the parcel in front of the delivery person before paying.</li>
                </ul>
              </article>
              <article className="policy-item" id="refund">
                <div className="policy-item-head">
                  <span className="policy-item-number">02</span>
                  <h2 className="policy-item-title">Return & Refund</h2>
                </div>
                <p>
                  Not satisfied? Return it easily — no stress, no hassle. You can request a return
                  within <strong>7 days</strong> of receiving your order.
                </p>
                <h3>You can return a product if</h3>
                <ul>
                  <li>You received a wrong, damaged or defective product.</li>
                  <li>The product is unused and in its original box with all accessories.</li>
                </ul>
                <h3>We cannot accept a return if</h3>
                <ul>
                  <li>The product is damaged by misuse, water or physical damage.</li>
                  <li>The product has been used, washed or its packaging is missing.</li>
                  <li>The return request is made after 7 days of delivery.</li>
                </ul>
                <h3>Refund process</h3>
                <p>
                  After we receive and check the returned product, your refund is sent within 3–7
                  working days through bKash, Nagad or bank transfer. If the product was wrong or
                  damaged, we also cover the return delivery charge.
                </p>
              </article>
              <article className="policy-item" id="exchange">
                <div className="policy-item-head">
                  <span className="policy-item-number">03</span>
                  <h2 className="policy-item-title">Exchange Policy</h2>
                </div>
                <p>
                  Want a different size, colour or pack? You can request an exchange within{' '}
                  <strong>7 days</strong> of delivery, as long as the product is unused and in its
                  original packaging.
                </p>
                <ol>
                  <li>Call or WhatsApp us with your order number and the item you want instead.</li>
                  <li>Send the product back to us, or hand it to our delivery partner.</li>
                  <li>
                    We ship the new item after checking the returned one. If the new item costs
                    more, you pay the difference; if it costs less, we refund the difference.
                  </li>
                </ol>
                <p>
                  Exchange delivery charges are paid by the customer, except when we sent a wrong or
                  defective product.
                </p>
              </article>
              <article className="policy-item" id="privacy">
                <div className="policy-item-head">
                  <span className="policy-item-number">04</span>
                  <h2 className="policy-item-title">Privacy Policy</h2>
                </div>
                <p>
                  Your privacy matters to us. We only collect what we need to deliver your order and
                  improve your shopping experience.
                </p>
                <h3>Information we collect</h3>
                <ul>
                  <li>Your name, phone number and delivery address when you place an order.</li>
                  <li>Your email address and message, if you contact us.</li>
                  <li>
                    Basic browsing data such as device type and pages visited, to improve the
                    website.
                  </li>
                </ul>
                <h3>How we use it</h3>
                <ul>
                  <li>To confirm, pack and deliver your order and to contact you about it.</li>
                  <li>To answer your questions and give customer support.</li>
                  <li>To tell you about offers, only if you choose to receive them.</li>
                </ul>
                <h3>Your information is safe</h3>
                <p>
                  We never sell your personal information. We share only the details needed for
                  delivery with our courier partners. Your cart and recent searches are saved only
                  in your own browser.
                </p>
              </article>
              <article className="policy-item" id="terms">
                <div className="policy-item-head">
                  <span className="policy-item-number">05</span>
                  <h2 className="policy-item-title">Terms of Service</h2>
                </div>
                <p>
                  By using this website or placing an order with Ehans Mart, you agree to these
                  terms.
                </p>
                <ul>
                  <li>
                    Prices, offers and stock can change without notice. The price shown when you
                    place the order is the price you pay.
                  </li>
                  <li>
                    Product images are for reference; colour may look slightly different on
                    different screens.
                  </li>
                  <li>
                    We may cancel an order if the product is out of stock, the details are
                    incorrect, or the order looks fraudulent. You will be informed by phone.
                  </li>
                  <li>
                    Please give a correct name, phone number and address. Orders that are refused at
                    delivery without a valid reason may not be accepted again.
                  </li>
                  <li>These terms are governed by the laws of Bangladesh.</li>
                </ul>
              </article>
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
