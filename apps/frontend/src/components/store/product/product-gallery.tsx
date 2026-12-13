'use client';

import { useEffect, useRef, useState } from 'react';
import type Swiper from 'swiper';
import { Slider, type SliderOptions } from '../slider';
import { useProduct } from './product-context';

const THUMB_OPTIONS: SliderOptions = {
  direction: 'vertical',
  loop: false,
  spaceBetween: 10,
  slidesPerView: 'auto',
  freeMode: true,
  mousewheel: true,
  watchSlidesProgress: true,
  breakpoints: {
    1: { direction: 'horizontal', spaceBetween: 10 },
    768: { direction: 'vertical', spaceBetween: 10 },
  },
};

const MAIN_OPTIONS: SliderOptions = {
  loop: true,
  autoHeight: true,
  spaceBetween: 10,
  pagination: { el: 'product-slider-pagination', clickable: true },
  navigation: { prevEl: 'ehans-pdp-nav.prev', nextEl: 'ehans-pdp-nav.next' },
};

const Chevron = ({ d }: { d: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={d}></path>
  </svg>
);

/** Product image slider with thumbnails + full-screen image modal (template product-slider-area). */
export function ProductGallery() {
  const { product, variant } = useProduct();
  const [thumbs, setThumbs] = useState<Swiper | null>(null);
  const [main, setMain] = useState<Swiper | null>(null);
  const shown = useRef<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const images = product.images;
  const alt = (i: number) => `${product.name} - image ${i + 1}`;

  // choosing a variant slides the gallery to its photo (jumps there on the first load)
  const variantId = variant?.id ?? null;
  const variantImage = variant?.imageUrl ?? null;
  useEffect(() => {
    if (!main || main.destroyed || !variantId || shown.current === variantId) return;
    const first = shown.current === null;
    shown.current = variantId;
    const index = variantImage ? images.findIndex((img) => img.url === variantImage) : -1;
    if (index >= 0 && main.realIndex !== index) main.slideToLoop(index, first ? 0 : 500);
  }, [main, variantId, variantImage, images]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setModalOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [modalOpen]);

  return (
    <>
      <div className="product-slider-area">
        <div className="product-slider-inner">
          <Slider
            className="swiper product-slider"
            options={{ ...MAIN_OPTIONS, loop: images.length > 1 }}
            thumbsSwiper={thumbs}
            onSwiper={setMain}
            wrapperProps={{
              onClick: (e) => {
                e.stopPropagation();
                setModalOpen(true);
              },
            }}
            controls={
              <>
                <div className="swiper-pagination product-slider-pagination"></div>
                {images.length > 1 ? (
                  // client demo: round prev / next buttons on the main photo
                  <>
                    <button
                      type="button"
                      className="ehans-pdp-nav prev"
                      aria-label="Previous image"
                    >
                      <Chevron d="m15 18-6-6 6-6" />
                    </button>
                    <button type="button" className="ehans-pdp-nav next" aria-label="Next image">
                      <Chevron d="m9 18 6-6-6-6" />
                    </button>
                  </>
                ) : null}
              </>
            }
          >
            {images.map((img, i) => (
              <div key={img.url + i} className="swiper-slide">
                <div className="product-slider-img">
                  <img src={img.url} alt={alt(i)} fetchPriority={i === 0 ? 'high' : undefined} />
                </div>
              </div>
            ))}
          </Slider>
          <Slider
            className="swiper product-slider-thumb"
            options={THUMB_OPTIONS}
            onSwiper={setThumbs}
          >
            {images.map((img, i) => (
              <div key={img.url + i} className="swiper-slide">
                <div className="product-slider-img">
                  <img src={img.url} alt={alt(i)} />
                </div>
              </div>
            ))}
          </Slider>
        </div>
      </div>

      <div
        className={`product-slider-modal${modalOpen ? ' active' : ''}`}
        onClick={() => setModalOpen(false)}
      >
        <button
          className="product-slider-modal-close"
          type="button"
          aria-label="product modal close"
          title="product modal close"
          onClick={(e) => {
            e.stopPropagation();
            setModalOpen(false);
          }}
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 18 18"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M3 15L15 3"
              stroke="#232323"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            ></path>
            <path
              d="M15 15L3 3"
              stroke="#232323"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            ></path>
          </svg>
        </button>
        <div className="product-slider-modal-content">
          <div className="product-slider-modal-items">
            {images.map((img, i) => (
              <div key={img.url + i} className="product-slider-modal-item">
                <img src={img.url} alt={alt(i)} loading="lazy" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
