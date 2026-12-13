'use client';

import { useState } from 'react';
import { useProduct } from './product-context';

/**
 * Client demo "ভিডিওতে দেখুন": the product's uploaded videos as two portrait cards under the
 * tabs, covered by the product photos; tap one to play it there (styles: .ehans-pv in
 * ehans-additions.css).
 */
export function ProductVideoCards() {
  const { product } = useProduct();
  const [playing, setPlaying] = useState<number | null>(null);
  const photos = product.images.map((i) => i.url);
  // the video's own cover; else (demo productVideos()) the second photo, else the first
  const poster = (i: number) =>
    product.videos[i]?.poster ?? photos[i + 1] ?? photos[0] ?? undefined;

  return (
    <div className="ehans-pv">
      <div className="pv-divider">ভিডিওতে দেখুন</div>
      <div className={`reels-track${product.videos.length === 1 ? ' single' : ''}`}>
        {product.videos.map(({ src }, i) => (
          <div key={src} className={`reel${playing === i ? ' playing' : ''}`}>
            {playing === i ? (
              <video src={src} poster={poster(i)} autoPlay playsInline controls />
            ) : (
              <button
                type="button"
                className="reel-open"
                aria-label={`Play video ${i + 1} of ${product.name}`}
                onClick={() => setPlaying(i)}
              >
                {poster(i) ? <img src={poster(i)} alt="" loading="lazy" /> : null}
                <span className="rl-play">
                  <i>
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  </i>
                </span>
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
