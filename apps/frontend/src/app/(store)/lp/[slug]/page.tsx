import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { Suspense } from 'react';
import {
  LandingClosingCta,
  LandingHero,
  LandingStickyBar,
} from '@/components/store/landing/landing-parts';
import { ProductPageSkeleton } from '@/components/store/loading/skeletons';
import { BuyNowPopup } from '@/components/store/product/buy-now-popup';
import { ProductProvider } from '@/components/store/product/product-context';
import { ProductGallery } from '@/components/store/product/product-gallery';
import { ProductInfo } from '@/components/store/product/product-info';
import { getLandingPage } from '@/lib/catalog';

export async function generateMetadata({ params }: PageProps<'/lp/[slug]'>): Promise<Metadata> {
  const { slug } = await params;
  await connection(); // request time: the landing page cache is short-lived
  const page = await getLandingPage(slug).catch(() => null);
  if (!page) return { title: 'Page not found' };
  const image = page.heroImage ?? page.product.images[0]?.url;
  return {
    title: page.title,
    description: page.metaDescription ?? page.subheadline ?? undefined,
    openGraph: { title: page.headline, images: image ? [image] : undefined },
  };
}

/** Landing page (Landing Pages admin): one product, its offer and the cash-on-delivery form. */
async function LandingContent({ params }: { params: PageProps<'/lp/[slug]'>['params'] }) {
  const { slug } = await params;
  await connection();
  const page = await getLandingPage(slug);
  if (!page) notFound();
  const { product } = page;

  return (
    <ProductProvider product={product} landingPageId={page.id}>
      <div className="lp-page">
        <LandingHero
          headline={page.headline}
          subheadline={page.subheadline}
          heroImage={page.heroImage}
          highlights={page.highlights}
          ctaText={page.ctaText}
        />

        {/* the product's own offer box: options, Bundle & Save, quantity, order buttons */}
        <section className="product-section lp-offer" id="order">
          <div className="container">
            <div className="product-page-content-wrap">
              <ProductGallery />
              <ProductInfo />
            </div>
          </div>
        </section>

        {page.bodyHtml ? (
          <section className="lp-body">
            <div className="container">
              {/* sanitized by the API (same allowlist as product descriptions) */}
              <div
                className="lp-body-content"
                dangerouslySetInnerHTML={{ __html: page.bodyHtml }}
              />
            </div>
          </section>
        ) : null}

        {page.faqs.length ? (
          <section className="lp-faq">
            <div className="container">
              <div className="section-heading-wrapper">
                <h2 className="section-heading">Questions & answers</h2>
              </div>
              <div className="faq-items">
                {page.faqs.map((f, i) => (
                  <details key={f.question} className="faq-item" open={i === 0}>
                    <summary>{f.question}</summary>
                    <div className="faq-item-answer">
                      <p>{f.answer}</p>
                    </div>
                  </details>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        <LandingClosingCta headline={page.headline} ctaText={page.ctaText} />
        <LandingStickyBar ctaText={page.ctaText} />
      </div>
      <BuyNowPopup />
    </ProductProvider>
  );
}

export default function LandingPage({ params }: PageProps<'/lp/[slug]'>) {
  return (
    <Suspense fallback={<ProductPageSkeleton />}>
      <LandingContent params={params} />
    </Suspense>
  );
}
