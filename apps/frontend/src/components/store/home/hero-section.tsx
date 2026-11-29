import type { HeroSlide } from '@ehans/shared';
import Link from 'next/link';
import { Slider, type SliderOptions } from '../slider';

const HERO_OPTIONS: SliderOptions = {
  slidesPerView: 1,
  grabCursor: true,
  spaceBetween: 16,
  loop: true,
  speed: 1000,
  autoplay: { delay: 3500, disableOnInteraction: false },
  pagination: { el: 'hero-pagination', clickable: true },
  navigation: { nextEl: 'hero-button-next', prevEl: 'hero-button-prev' },
  breakpoints: { 1: { spaceBetween: 0 }, 993: { spaceBetween: 16 } },
};

/** Content → Home banners: the hero slides (launch default: the live ehansmart.com hero). */
export function HeroSection({ slides }: { slides: HeroSlide[] }) {
  // loop/autoplay only make sense with more than one slide
  const options: SliderOptions =
    slides.length > 1 ? HERO_OPTIONS : { ...HERO_OPTIONS, loop: false, autoplay: false };
  return (
    <section className="hero-section">
      <div className="container">
        <Slider
          className="swiper hero-slider"
          options={options}
          controls={
            <>
              <div className="swiper-pagination hero-pagination"></div>
              <div className="swiper-button-prev hero-button-prev"></div>
              <div className="swiper-button-next hero-button-next"></div>
            </>
          }
        >
          {slides.map((s, i) => (
            <div key={`${s.desktop}-${i}`} className="swiper-slide">
              <Link href={s.href} className="slider-hero-item">
                <img
                  src={s.desktop}
                  alt={s.heading}
                  className="desktop-img"
                  fetchPriority={i === 0 ? 'high' : undefined}
                />
                <img src={s.mobile ?? s.desktop} alt={s.heading} className="mobile-img" />
                <div className="slider-hero-overlay">
                  <div className="container">
                    <div className="hero-content-inner">
                      <div className="hero-content">
                        {s.heading ? (
                          i === 0 ? (
                            <h1 className="hero-content-heading">{s.heading}</h1>
                          ) : (
                            <p className="hero-content-heading">{s.heading}</p>
                          )
                        ) : null}
                      </div>
                    </div>
                  </div>
                </div>
              </Link>
            </div>
          ))}
        </Slider>
      </div>
    </section>
  );
}
