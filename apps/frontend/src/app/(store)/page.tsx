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
import { getHomeContent } from '@/lib/content';

export const metadata: Metadata = { title: 'Home' };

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
    </>
  );
}
