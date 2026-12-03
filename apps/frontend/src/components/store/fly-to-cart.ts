'use client';

/**
 * "Add to cart" floating bubble: a rounded copy of the product photo floats from where the
 * shopper tapped into the floating cart tab (layout/side-cart.tsx; it slides in, then gets a
 * `got` wiggle and a ring), or into the header cart icon, which then pops, when the tab
 * isn't shown (cart / checkout pages, drawer open).
 *
 * The float comes from moving the two axes separately: the outer box slides across with an
 * ease-in-out, while the photo inside first lifts a little (an easing that dips below zero)
 * and then drops into the cart, shrinking and fading on the way. Together they draw a soft arc.
 * Styles: `.ehans-cart-bubble` in styles/store/ehans-additions.css.
 */
const DURATION = 750;
const MIN_SIZE = 48;
const MAX_SIZE = 110;

export function flyToCart(
  source: Element | null | undefined,
  image: string | null | undefined,
  { fromImage = false } = {},
): void {
  if (typeof window === 'undefined') return;
  if (!source || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const side = sideCartTarget();
  const cartIcon =
    side?.icon ??
    [...document.querySelectorAll<HTMLElement>('.dh-cart, .navbar-icon.cart-drawer-open')].find(
      (icon) => icon.getClientRects().length > 0,
    );
  if (!cartIcon) return;

  const from = source.getBoundingClientRect();
  const to = side?.rect ?? cartIcon.getBoundingClientRect();
  const base = fromImage ? Math.min(from.width, from.height) : from.width;
  if (!base) {
    if (side) delete side.tab.dataset.flying;
    return;
  }
  const size = Math.min(MAX_SIZE, Math.max(MIN_SIZE, base));
  const left = from.left + from.width / 2 - size / 2;
  const top = from.top + from.height / 2 - size / 2;
  const dx = to.left + to.width / 2 - size / 2 - left;
  const dy = to.top + to.height / 2 - size / 2 - top;

  const box = document.createElement('div');
  box.className = 'ehans-cart-bubble';
  box.setAttribute('aria-hidden', 'true');
  Object.assign(box.style, {
    left: `${left}px`,
    top: `${top}px`,
    width: `${size}px`,
    height: `${size}px`,
  });
  // the product photo, or a plain brand-coloured bubble when there is none
  const bubble = document.createElement(image ? 'img' : 'span');
  if (bubble instanceof HTMLImageElement && image) {
    bubble.src = image;
    bubble.alt = '';
  }
  box.appendChild(bubble);
  document.body.appendChild(box);

  // across: smooth in and out
  box.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${dx}px)` }], {
    duration: DURATION,
    easing: 'cubic-bezier(.4, 0, .6, 1)',
    fill: 'forwards',
  });
  // up a little first, then down into the cart, shrinking and fading
  bubble
    .animate(
      [
        { transform: 'translateY(0) scale(1)', opacity: 1 },
        { transform: `translateY(${dy}px) scale(.18)`, opacity: 0.5 },
      ],
      { duration: DURATION, easing: 'cubic-bezier(.45, -0.55, .85, .45)', fill: 'forwards' },
    )
    .finished.then(() => {
      box.remove();
      if (side) {
        // the floating cart wiggles and a ring spreads from its bag
        const tab = side.tab;
        delete tab.dataset.flying;
        tab.classList.remove('bump', 'got');
        void tab.offsetWidth;
        tab.classList.add('got');
        const ring = document.createElement('span');
        ring.className = 'sc-ring';
        tab.querySelector('.sc-top')?.appendChild(ring);
        window.setTimeout(() => {
          tab.classList.remove('got');
          ring.remove();
        }, 700);
        return;
      }
      // the cart icon pops when the bubble lands
      cartIcon.animate(
        [
          { transform: 'scale(1)' },
          { transform: 'scale(1.3)' },
          { transform: 'scale(.92)' },
          { transform: 'scale(1)' },
        ],
        { duration: 450, easing: 'ease-out' },
      );
    })
    .catch(() => {
      box.remove();
      if (side) delete side.tab.dataset.flying;
    });
}

/** The product page's current gallery photo while it is on screen (the bubble starts there). */
export function productPhotoOnScreen(): Element | null {
  const img =
    document.querySelector('.product-slider .swiper-slide-active .product-slider-img img') ??
    document.querySelector('.product-slider .product-slider-img img');
  if (!img) return null;
  const r = img.getBoundingClientRect();
  return r.width > 0 && r.bottom > 0 && r.top < window.innerHeight ? img : null;
}

/**
 * The floating cart tab's bag icon, where it WILL be once the tab has slid in (it may still be
 * off-screen when the first product is added). null when the tab isn't used on this screen.
 */
function sideCartTarget(): { tab: HTMLElement; icon: HTMLElement; rect: DOMRect } | null {
  const tab = document.querySelector<HTMLElement>('.ehans-side-cart');
  // blocked = hidden on this page (cart, checkout) or while the cart drawer is open
  if (!tab || tab.dataset.blocked === '1' || getComputedStyle(tab).display === 'none') return null;
  const icon = tab.querySelector<HTMLElement>('.sc-ic');
  if (!icon) return null;
  const r = icon.getBoundingClientRect();
  // the tab may still be off-screen (empty cart): aim where it lands once slid in
  const shift = tab.getBoundingClientRect().left - (window.innerWidth - tab.offsetWidth);
  tab.dataset.flying = '1';
  return { tab, icon, rect: new DOMRect(r.left - shift, r.top, r.width, r.height) };
}
