import { DEFAULT_HOME_CONTENT, type HomeCatalog } from '@ehans/shared';
import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { CategoryRowSkeleton, TrendingGridSkeleton } from '@/components/store/loading/skeletons';
import { CategorySlider } from '@/components/store/category-slider';
import { GridBannerSection } from '@/components/store/home/grid-banner-section';
import { HeroSection } from '@/components/store/home/hero-section';
import { TrendingGrid } from '@/components/store/home/trending-grid';
import { getHomeCatalog } from '@/lib/catalog';
import { getHomeContent, getSeoSettings } from '@/lib/content';
import { getStoreSettings } from '@/lib/store-settings';
import { getPublicEnv } from '@/lib/env';

/** Marketing → SEO: the home page title in Google (empty = the default). */
export async function generateMetadata(): Promise<Metadata> {
  const seo = await getSeoSettings();
  return { title: seo.title ? { absolute: seo.title } : 'Home' };
}

/** Structured data: the shop's name, logo and phone (Marketing → SEO → Organization). */
async function OrganizationJsonLd() {
  await connection();
  const [seo, store] = await Promise.all([getSeoSettings(), getStoreSettings()]);
  if (!seo.schemaOrganization) return null;
  const site = getPublicEnv().NEXT_PUBLIC_SITE_URL.replace(/\/+$/, '');
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: store.name,
    url: site,
    logo: `${site}/brand/icon`,
    ...(store.phone ? { telephone: store.phone } : {}),
    ...(store.email ? { email: store.email } : {}),
  };
  return (
    <script
      type="application/ld+json"
      // JSON from our own settings; "<" is escaped so it can't close the tag
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }}
    />
  );
}

async function loadHome(): Promise<HomeCatalog | null> {
  await connection();
  try {
    return await getHomeCatalog();
  } catch {
    return null;
  }
}

async function loadContent() {
  await connection();
  return getHomeContent();
}

async function HomeHero() {
  return <HeroSection slides={(await loadContent()).heroSlides} />;
}

async function HomeCategories() {
  const home = await loadHome();
  return home ? <CategorySlider categories={home.categories} /> : null;
}

async function HomeBanners() {
  return <GridBannerSection banners={(await loadContent()).gridBanners} />;
}

async function HomeTrending() {
  const home = await loadHome();
  return home?.trending ? <TrendingGrid grid={home.trending} /> : null;
}

/**
 * Same sections, in the same order, as the live ehansmart.com home page. Hero and banners come
 * from Content → Home banners (the static shell shows the launch ones while they load); the grid
 * is the collection chosen in Content → Featured collections.
 */
export default function HomePage() {
  return (
    <>
      <Suspense fallback={<HeroSection slides={DEFAULT_HOME_CONTENT.heroSlides} />}>
        <HomeHero />
      </Suspense>
      <Suspense fallback={<CategoryRowSkeleton />}>
        <HomeCategories />
      </Suspense>
      <Suspense fallback={<GridBannerSection banners={DEFAULT_HOME_CONTENT.gridBanners} />}>
        <HomeBanners />
      </Suspense>
      <Suspense fallback={<TrendingGridSkeleton />}>
        <HomeTrending />
      </Suspense>
      <Suspense fallback={null}>
        <OrganizationJsonLd />
      </Suspense>
    </>
  );
}
