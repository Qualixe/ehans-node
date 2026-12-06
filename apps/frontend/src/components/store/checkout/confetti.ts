'use client';

const COLORS = ['#ff5554', '#ffd43b', '#14b23d', '#4dabf7', '#f783ac', '#ffa94d'];
const RUN_MS = 3300;
const FADE_FROM_MS = 2600;

/**
 * Thank-you celebration (client's storefront demo): soft confetti falling from the top for about
 * three seconds, drawn on a canvas that removes itself. Skipped with reduced motion.
 */
export function celebrate(): void {
  if (typeof window === 'undefined') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'ehans-confetti';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.remove();
    return;
  }
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = (canvas.width = window.innerWidth * dpr);
  const H = (canvas.height = window.innerHeight * dpr);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  const count = window.innerWidth < 640 ? 90 : 150;
  const pieces = Array.from({ length: count }, () => ({
    x: Math.random() * W,
    y: -Math.random() * H * 0.5,
    w: (6 + Math.random() * 6) * dpr,
    h: (8 + Math.random() * 8) * dpr,
    vx: (Math.random() - 0.5) * 2 * dpr,
    vy: (2 + Math.random() * 3) * dpr,
    r: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.2,
    color: COLORS[Math.floor(Math.random() * COLORS.length)]!,
    round: Math.random() < 0.3,
  }));
  const start = performance.now();
  const tick = (now: number) => {
    const elapsed = now - start;
    ctx.clearRect(0, 0, W, H);
    ctx.globalAlpha =
      elapsed > FADE_FROM_MS
        ? Math.max(0, 1 - (elapsed - FADE_FROM_MS) / (RUN_MS - FADE_FROM_MS))
        : 1;
    for (const p of pieces) {
      // a gentle side-to-side sway while falling
      p.x += p.vx + Math.sin(elapsed / 400 + p.r) * 0.6 * dpr;
      p.y += p.vy;
      p.r += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.r);
      ctx.fillStyle = p.color;
      if (p.round) {
        ctx.beginPath();
        ctx.arc(0, 0, p.w / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      }
      ctx.restore();
    }
    if (elapsed < RUN_MS) requestAnimationFrame(tick);
    else canvas.remove();
  };
  requestAnimationFrame(tick);
}
