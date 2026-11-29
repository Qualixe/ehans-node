import type { GridBanner } from '@ehans/shared';
import Link from 'next/link';

/** Content → Home banners: up to three grid banners (the theme's grid-banner-item1…3 places). */
export function GridBannerSection({ banners }: { banners: GridBanner[] }) {
  if (!banners.length) return null;
  return (
    <section className="grid-banner-section">
      <div className="container">
        <div className="grid-banner-items">
          {banners.slice(0, 3).map((b, i) => (
            <div key={i} className={`grid-banner-item grid-banner-item${i + 1}`}>
              <Link className="grid-banner-item-inner" href={b.href}>
                <div className="grid-banner-item-img">
                  <img src={b.desktop} alt={b.title} className="desktop-img" />
                  <img src={b.mobile ?? b.desktop} alt={b.title} className="mobile-img" />
                </div>
                <div className="grid-banner-item-content">
                  <div className="grid-banner-item-content-inner">
                    <h2 className="grid-banner-item-content-title">{b.title}</h2>
                    {b.text ? <p className="grid-banner-item-content-text">{b.text}</p> : null}
                    <div className="btn secondary-btn">
                      shop now
                      <span></span>
                    </div>
                  </div>
                </div>
              </Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
