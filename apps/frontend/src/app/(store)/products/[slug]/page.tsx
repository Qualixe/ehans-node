import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { ProductPageSkeleton } from '@/components/store/loading/skeletons';
import { CardSliderSection } from '@/components/store/card-slider-section';
import { CollectionCategorySection } from '@/components/store/collection-category-section';
import { BuyNowPopup } from '@/components/store/product/buy-now-popup';
import { ProductProvider } from '@/components/store/product/product-context';
import { ProductGallery } from '@/components/store/product/product-gallery';
import { ProductInfo } from '@/components/store/product/product-info';
import { RecentlyViewed } from '@/components/store/product/recently-viewed';
import { ProductReviews } from '@/components/store/product/product-reviews';
import { StickyAddToCart } from '@/components/store/product/sticky-add-to-cart';
import { getCategories, getHomeCatalog, getProduct, getProductReviews } from '@/lib/catalog';
import { getSeoSettings } from '@/lib/content';
import { getPublicEnv } from '@/lib/env';
import { collectionUrl } from '@/lib/format';
import type { ProductDetail } from '@ehans/shared';
import { getFaqs } from '@/lib/content';

export async function generateMetadata({
  params,
}: PageProps<'/products/[slug]'>): Promise<Metadata> {
  const { slug } = await params;
  try {
    const product = await getProduct(slug);
    if (!product) return { title: 'Product not found' };
    return {
      title: product.name,
      description: product.shortDescription ?? undefined,
      openGraph: { images: product.images[0] ? [product.images[0].url] : undefined },
    };
  } catch {
    return { title: 'Product' };
  }
}

/** Structured data for Google (Marketing → SEO): Product (price, stock, rating) and Breadcrumb. */
async function ProductJsonLd({ product }: { product: ProductDetail }) {
  const seo = await getSeoSettings();
  const site = getPublicEnv().NEXT_PUBLIC_SITE_URL.replace(/\/+$/, '');
  const url = `${site}/products/${product.slug}`;
  const abs = (u: string) => (u.startsWith('http') ? u : `${site}${u}`);
  const blocks: object[] = [];
  if (seo.schemaProduct)
    blocks.push({
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.name,
      sku: product.sku,
      ...(product.images.length ? { image: product.images.map((i) => abs(i.url)) } : {}),
      ...(product.shortDescription ? { description: product.shortDescription } : {}),
      ...(product.brand ? { brand: { '@type': 'Brand', name: product.brand } } : {}),
      offers: {
        '@type': 'Offer',
        url,
        priceCurrency: 'BDT',
        price: product.price,
        availability: product.inStock
          ? product.stock > 0
            ? 'https://schema.org/InStock'
            : 'https://schema.org/PreOrder'
          : 'https://schema.org/OutOfStock',
      },
      ...(product.ratingCount && product.ratingAverage
        ? {
            aggregateRating: {
              '@type': 'AggregateRating',
              ratingValue: product.ratingAverage,
              reviewCount: product.ratingCount,
            },
          }
        : {}),
    });
  if (seo.schemaBreadcrumb)
    blocks.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${site}/` },
        ...product.breadcrumbs.map((c, i) => ({
          '@type': 'ListItem',
          position: i + 2,
          name: c.name,
          item: abs(collectionUrl(c.slug)),
        })),
        {
          '@type': 'ListItem',
          position: product.breadcrumbs.length + 2,
          name: product.name,
          item: url,
        },
      ],
    });
  return blocks.map((b, i) => (
    <script
      key={i}
      type="application/ld+json"
      // JSON built from the catalog; "<" is escaped so it can't close the tag
      dangerouslySetInnerHTML={{ __html: JSON.stringify(b).replace(/</g, '\\u003c') }}
    />
  ));
}

async function ProductContent({ params }: { params: PageProps<'/products/[slug]'>['params'] }) {
  const { slug } = await params;
  await connection();
  const product = await getProduct(slug);
  if (!product) notFound();

  const [home, categories, storeFaqs, reviews] = await Promise.all([
    getHomeCatalog().catch(() => null),
    getCategories().catch(() => []),
    getFaqs().catch(() => []),
    getProductReviews(product.slug),
  ]);
  const popular = (home?.popular ?? []).filter((p) => p.id !== product.id);
  const topCategory = categories.find((c) => c.id === product.breadcrumbs[0]?.id);

  return (
    <ProductProvider product={product}>
      <section
        className="product-section"
        data-price={product.price}
        data-stock={product.stock}
        data-stock-max={Math.max(product.stock + product.soldCount, product.stock)}
      >
        <div className="container">
          <div className="product-page-content-wrap">
            <ProductGallery />
            <ProductInfo storeFaqs={storeFaqs} />
          </div>
        </div>
      </section>
      <BuyNowPopup />
      <ProductReviews
        slug={product.slug}
        productName={product.name}
        productImage={product.images[0]?.url ?? null}
        initial={reviews}
      />
      <CardSliderSection
        title="Popular Right Now"
        href={collectionUrl()}
        products={popular.length ? popular : product.related}
      />
      <RecentlyViewed
        current={{
          id: product.id,
          slug: product.slug,
          name: product.name,
          price: product.price,
          compareAtPrice: product.compareAtPrice,
          discountPercent: product.discountPercent,
          image: product.image,
          hoverImage: product.hoverImage,
          ratingAverage: product.ratingAverage,
          ratingCount: product.ratingCount,
          inStock: product.inStock,
          category: product.category,
          hasVariants: product.hasVariants,
        }}
      />
      <CollectionCategorySection
        className="category-section product-category collection-category"
        heading={<h2 className="title h5">Explore More in Categories</h2>}
        categories={topCategory?.children.length ? topCategory.children : categories}
      />
      <StickyAddToCart />
      <ProductJsonLd product={product} />
    </ProductProvider>
  );
}

export default function ProductPage({ params }: PageProps<'/products/[slug]'>) {
  return (
    <Suspense fallback={<ProductPageSkeleton />}>
      <ProductContent params={params} />
    </Suspense>
  );
}
