'use client';

import {
  bundleDisplay,
  DISTRICTS,
  guessDistrict,
  MAX_QUANTITY_PER_ITEM,
  type PublicLandingPage,
} from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef } from 'react';
import {
  checkoutSessionKey,
  resetCheckoutSession,
  saveDraft,
} from '@/components/store/checkout/incomplete';
import { confirmationUrl } from '@/components/store/checkout/order-form';
import { placeOrder } from '@/lib/checkout-actions';
import { quoteCheckout } from '@/lib/checkout-quote';
import { countLandingView } from '@/lib/landing-actions';
import { trackEvent } from '@/lib/tracking';
import { buildLandingDocument, type EmbedConfig } from './checkout-embed';

const DISTRICT_CHOICES = [...DISTRICTS]
  .sort((a, b) => a.name.localeCompare(b.name))
  .map((d) => ({ key: d.key, label: `${d.bn} (${d.name})` }));
const DISTRICT_KEYS = new Set(DISTRICTS.map((d) => d.key));

type Selection = { variantId: string | null; qty: number; upsell: boolean };
type FrameMessage = { t: string; id?: number; [k: string]: unknown };

/**
 * Landing pages → Custom HTML: the admin's page fills the window in a sandboxed frame (no
 * allow-same-origin: it can't read the shop's cookies or call the API as the shopper), and its
 * [checkout] form asks this page for quotes and to place the order. Everything the frame sends
 * is checked here: only this page's product, its variants, bundle sizes and upsell.
 */
export function LandingHtml({ page }: { page: PublicLandingPage }) {
  const router = useRouter();
  const frame = useRef<HTMLIFrameElement>(null);
  const product = page.product;
  const bundles = useMemo(
    () => [...product.bundles].sort((a, b) => a.quantity - b.quantity),
    [product.bundles],
  );
  const variants = useMemo(
    () => (product.options.length ? product.variants : []),
    [product.options.length, product.variants],
  );
  const stock = variants.length ? Math.max(0, ...variants.map((v) => v.stock)) : product.stock;
  const maxQty = Math.max(1, Math.min(MAX_QUANTITY_PER_ITEM, stock || 1));

  const srcDoc = useMemo(() => {
    const firstVariant = variants.find((v) => v.stock > 0) ?? null;
    const unit = firstVariant?.price ?? product.price;
    const config: EmbedConfig = {
      cta: page.ctaText,
      variants: variants.map((v) => ({ id: v.id, title: v.title, stock: v.stock })),
      variantId: firstVariant?.id ?? null,
      packs: bundles.map((b) => {
        const show = bundleDisplay(unit, b);
        return {
          qty: b.quantity,
          title: b.title,
          sub: b.perPieceText,
          badge: b.badge,
          price: show.total,
          compareAt: show.compareAt,
        };
      }),
      qty: (bundles.find((b) => b.isDefault) ?? bundles[0])?.quantity ?? 1,
      maxQty,
      upsell: page.upsell
        ? { name: page.upsell.name, price: page.upsell.price, image: page.upsell.image }
        : null,
      districts: DISTRICT_CHOICES,
    };
    return buildLandingDocument(page.customHtml ?? '', config);
    // the page data is fixed for this render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  // one view per browser session (as the template counts)
  useEffect(() => {
    const key = `lp-view:${page.slug}`;
    try {
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, '1');
    } catch {
      // storage blocked: count anyway
    }
    void countLandingView(page.slug);
  }, [page.slug]);

  // the frame is the page: the window itself doesn't scroll
  useEffect(() => {
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = 'hidden';
    return () => {
      html.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    /** what the frame asked for, reduced to this page's own choices (else null) */
    const items = (raw: unknown) => {
      const s = (raw ?? {}) as Partial<Selection>;
      const qty = Number(s.qty);
      if (!Number.isInteger(qty) || qty < 1 || qty > maxQty) return null;
      if (bundles.length && !bundles.some((b) => b.quantity === qty)) return null;
      const variantId = variants.length
        ? (variants.find((v) => v.id === s.variantId)?.id ?? null)
        : null;
      if (variants.length && !variantId) return null;
      return [
        { productId: product.id, variantId, quantity: qty },
        ...(s.upsell === true && page.upsell
          ? [{ productId: page.upsell.productId, variantId: page.upsell.variantId, quantity: 1 }]
          : []),
      ];
    };
    const district = (v: unknown) => (typeof v === 'string' && DISTRICT_KEYS.has(v) ? v : null);
    const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

    const onMessage = async (e: MessageEvent) => {
      const win = frame.current?.contentWindow;
      if (!win || e.source !== win) return;
      const m = e.data as FrameMessage;
      if (!m || typeof m.t !== 'string') return;
      const reply = (data: Record<string, unknown>) =>
        win.postMessage({ t: 'ehc:reply', id: m.id, ...data }, '*');

      if (m.t === 'ehc:quote') {
        const list = items(m.sel);
        if (!list) return reply({ error: 'এই প্যাকেজটি এখন পাওয়া যাচ্ছে না' });
        const r = await quoteCheckout(list, district(m.district), null, null, page.id);
        return reply('quote' in r ? { quote: r.quote } : { error: r.error });
      }
      if (m.t === 'ehc:guess') {
        return reply({ district: guessDistrict(text(m.address, 300))?.district.key ?? null });
      }
      if (m.t === 'ehc:focus') {
        const list = items(m.sel);
        trackEvent('InitiateCheckout', {
          value: product.price * (list?.[0]?.quantity ?? 1),
          contentIds: [product.id],
          numItems: list?.[0]?.quantity ?? 1,
        });
        return;
      }
      if (m.t === 'ehc:draft') {
        const list = items(m.sel);
        const v = (m.values ?? {}) as Record<string, unknown>;
        if (list) {
          saveDraft({
            name: text(v.name, 120),
            phone: text(v.phone, 20),
            address: text(v.address, 300),
            district: district(v.district) ?? '',
            items: list,
          });
        }
        return;
      }
      if (m.t === 'ehc:order') {
        const list = items(m.sel);
        const f = (m.form ?? {}) as Record<string, unknown>;
        const d = district(f.district);
        if (!list || !d) return reply({ ok: false, error: 'আপনার জেলা ও প্যাকেজ আবার বেছে নিন' });
        const r = await placeOrder({
          mode: 'buy_now',
          items: list,
          customerName: text(f.name, 120).trim(),
          phone: text(f.phone, 20),
          address: text(f.address, 300).trim(),
          district: d,
          couponCode: null,
          landingPageId: page.id,
          sessionKey: checkoutSessionKey() || null,
        });
        if ('errors' in r) {
          return reply({
            ok: false,
            error: r.errors[0] ?? 'Something went wrong. Please try again or call us.',
          });
        }
        reply({ ok: true });
        resetCheckoutSession();
        router.push(confirmationUrl(r.order));
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [bundles, variants, maxQty, page.id, page.upsell, product.id, product.price, router]);

  return (
    <iframe
      ref={frame}
      title={page.title}
      srcDoc={srcDoc}
      // no allow-same-origin: the admin's scripts run in an opaque origin, away from the shop
      sandbox="allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-top-navigation-by-user-activation"
      style={{
        position: 'fixed',
        inset: 0,
        width: '100%',
        height: '100%',
        border: 0,
        background: '#fff',
        zIndex: 2147483000,
      }}
    />
  );
}
