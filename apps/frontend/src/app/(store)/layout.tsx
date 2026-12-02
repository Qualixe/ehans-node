import '@/styles/store/index.css';
import '@/styles/store-loading.css';
import { StoreChrome } from '@/components/store/layout/store-chrome';
import { StoreUiProvider } from '@/components/store/providers/store-ui';
import { getSeoSettings } from '@/lib/content';
import type { Metadata } from 'next';

/** Marketing → SEO: description, keywords, search-engine verification and the share image. */
export async function generateMetadata(): Promise<Metadata> {
  const seo = await getSeoSettings();
  return {
    ...(seo.description ? { description: seo.description } : {}),
    ...(seo.keywords ? { keywords: seo.keywords } : {}),
    verification: {
      ...(seo.googleVerification ? { google: seo.googleVerification } : {}),
      ...(seo.bingVerification ? { other: { 'msvalidate.01': seo.bingVerification } } : {}),
    },
    ...(seo.shareImage ? { openGraph: { images: [seo.shareImage] } } : {}),
  };
}

export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return (
    <StoreUiProvider>
      <StoreChrome>{children}</StoreChrome>
    </StoreUiProvider>
  );
}
