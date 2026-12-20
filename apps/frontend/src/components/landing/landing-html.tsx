'use client';

import {
  applyAreaSuggestion,
  BUMP_DISCOUNT_PERCENT,
  bumpNote,
  bundleDisplay,
  DISTRICTS,
  guessDistrict,
  MANUAL_ACCOUNT_KINDS,
  MAX_QUANTITY_PER_ITEM,
  type OrderBump,
  type PostOfferChoice,
  postOfferPackPrice,
  type PublicLandingPage,
  type PublicStoreSettings,
  suggestAreas,
  TRX_ID_PATTERN,
} from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef } from 'react';
import {
  checkoutSessionKey,
  resetCheckoutSession,
  saveDraft,
} from '@/components/store/checkout/incomplete';
import { confirmationUrl } from '@/components/store/checkout/order-form';
import { placeOrder, sendCheckoutOtp } from '@/lib/checkout-actions';
import { paymentOptions, quoteCheckout } from '@/lib/checkout-quote';
import { countLandingView } from '@/lib/landing-actions';
import { trackEvent } from '@/lib/tracking';
import { buildLandingDocument, type EmbedBumpPick, type EmbedConfig } from './checkout-embed';
import { landingOptions } from './variant-options';

// Dhaka first, then Bangla order (as the design's district list)
const DISTRICT_CHOICES = [...DISTRICTS]
  .sort((a, b) =>
    a.name === 'Dhaka' ? -1 : b.name === 'Dhaka' ? 1 : a.bn.localeCompare(b.bn, 'bn'),
  )
  .map((d) => ({ key: d.key, bn: d.bn, name: d.name }));
const tk = (n: number) => `৳${Math.round(n).toLocaleString('en-US')}`;
const WALLETS = [
  { m: 'bkash_manual', key: 'bkash', cls: 'bk', name: 'bKash', bn: 'বিকাশ' },
  { m: 'nagad_manual', key: 'nagad', cls: 'ng', name: 'Nagad', bn: 'নগদ' },
] as const;
const DISTRICT_KEYS = new Set(DISTRICTS.map((d) => d.key));

type Selection = {
  variantId: string | null;
  qty: number;
  upsell: boolean;
  /** the order bump's option and pieces */
  bv?: string | null;
  bq?: number;
};

/** The order bump's options and packs for the frame, with display prices for every pick. */
function bumpPickOf(bump: OrderBump): EmbedBumpPick | null {
  const variants = bump.variants ?? [];
  const packs = bump.packs ?? [];
  if (variants.length < 2 && !packs.length) return null;
  const percent = bump.percent ?? BUMP_DISCOUNT_PERCENT;
  const prices: EmbedBumpPick['prices'] = {};
  for (const v of variants.length ? variants : [null]) {
    for (const pack of [null, ...packs]) {
      const { total, compareAt } = postOfferPackPrice(v?.price ?? bump.compareAt, pack, percent);
      prices[`${v?.id ?? ''}|${pack?.quantity ?? 1}`] = [total, compareAt];
    }
  }
  return {
    base: bump.name,
    variants: variants.map((v) => ({ id: v.id, title: v.title, img: v.image, stock: v.stock })),
    packs: packs.map((p) => ({ qty: p.quantity, title: p.title || `${p.quantity} পিস` })),
    single: bump.singleTitle || '১ পিস',
    prices,
    variantId: variants.length ? bump.variantId : null,
    stock: bump.stock ?? 0,
  };
}
type FrameMessage = { t: string; id?: number; [k: string]: unknown };

/**
 * Landing pages → Custom HTML: the admin's page fills the window in a sandboxed frame (no
 * allow-same-origin: it can't read the shop's cookies or call the API as the shopper), and its
 * [checkout] form asks this page for quotes and to place the order. Everything the frame sends
 * is checked here: only this page's product, its variants, bundle sizes and upsell.
 */
export function LandingHtml({
  page,
  store,
  bump = null,
}: {
  page: PublicLandingPage;
  store: PublicStoreSettings;
  /** the checkout's recommended product, used when the page has no hand-picked add-on */
  bump?: OrderBump | null;
}) {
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
  // the order bump: the API prices it (addBump), it is not one of the order's own lines
  const autoBump = page.upsell ? null : bump;

  const srcDoc = useMemo(() => {
    const firstVariant = variants.find((v) => v.stock > 0) ?? null;
    const unit = firstVariant?.price ?? product.price;
    const images = product.images.map((i) => i.url).filter(Boolean);
    const packs: EmbedConfig['packs'] = bundles.length
      ? bundles.map((b, i) => {
          const show = bundleDisplay(unit, b);
          return {
            key: `b${b.quantity}`,
            qty: b.quantity,
            variantId: null,
            title: b.title,
            // the bundle's own text when the page shows it (older % bundles: per piece)
            sub: !page.showPackText
              ? null
              : (b.perPieceText ??
                (b.price === null && b.quantity > 1 ? `${tk(show.total / b.quantity)}/PCS` : null)),
            badge: b.badge,
            price: show.total,
            compareAt: show.compareAt,
            img:
              b.image ?? firstVariant?.imageUrl ?? images[i % Math.max(1, images.length)] ?? null,
            // no package picture of its own: follows the chosen option's picture
            vImg: !b.image,
            soldOut: false,
          };
        })
      : variants.length
        ? variants.map((v) => ({
            key: v.id,
            qty: 1,
            variantId: v.id,
            title: v.title,
            sub: null,
            badge: null,
            price: v.price,
            compareAt: v.compareAtPrice && v.compareAtPrice > v.price ? v.compareAtPrice : null,
            img: v.imageUrl ?? images[0] ?? null,
            soldOut: v.stock <= 0,
          }))
        : [
            {
              key: 'one',
              qty: 1,
              variantId: null,
              title: product.name,
              sub: null,
              badge: null,
              price: product.price,
              compareAt:
                product.compareAtPrice && product.compareAtPrice > product.price
                  ? product.compareAtPrice
                  : null,
              img: images[0] ?? null,
              soldOut: false,
            },
          ];
    const config: EmbedConfig = {
      cta: page.ctaText,
      productName: product.name,
      packs,
      packKey: bundles.length
        ? `b${(bundles.find((b) => b.isDefault) ?? bundles[0])!.quantity}`
        : (firstVariant?.id ?? 'one'),
      variants: variants.map((v) => ({
        id: v.id,
        title: v.title,
        stock: v.stock,
        opts: v.options,
        img: v.imageUrl ?? null,
      })),
      options: variants.length ? landingOptions(product.options, variants) : [],
      optionNames: variants.length ? product.options.map((o) => o.name) : [],
      variantId: firstVariant?.id ?? null,
      bundles: bundles.length > 0,
      qtyBox: !bundles.length && !variants.length,
      maxQty,
      upsell: page.upsell
        ? {
            name: page.upsell.name,
            price: page.upsell.price,
            compareAt: page.upsell.compareAtPrice,
            image: page.upsell.image,
            note: bumpNote(store.bumpNote),
          }
        : autoBump
          ? {
              name: autoBump.variantTitle
                ? `${autoBump.name} (${autoBump.variantTitle})`
                : autoBump.name,
              price: autoBump.price,
              compareAt: autoBump.compareAt > autoBump.price ? autoBump.compareAt : null,
              image: autoBump.image,
              note: bumpNote(store.bumpNote, autoBump.note),
              pick: bumpPickOf(autoBump),
            }
          : null,
      districts: DISTRICT_CHOICES,
      charges: { inside: store.deliveryInsideDhaka, outside: store.deliveryOutsideDhaka },
      heading: true,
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
    const wallets = (p: Awaited<ReturnType<typeof paymentOptions>>) =>
      WALLETS.flatMap((w) => {
        const a = p?.manual[w.key];
        return a
          ? [
              {
                m: w.m,
                cls: w.cls,
                name: w.name,
                bn: w.bn,
                number: a.number,
                kind: MANUAL_ACCOUNT_KINDS[a.kind].bn,
                action: MANUAL_ACCOUNT_KINDS[a.kind].action,
              },
            ]
          : [];
      });
    /** the recommended product ticked in the frame (only when the page has no own add-on) */
    const bumpOf = (raw: unknown): { addBump: boolean; choice: PostOfferChoice | null } | null => {
      if (!autoBump) return null;
      const s = raw as Partial<Selection> | null;
      // only this offer's own options and packs (the API checks stock and prices it)
      const variant = autoBump.variants?.find((v) => v.id === s?.bv);
      const pieces =
        typeof s?.bq === 'number' && autoBump.packs?.some((p) => p.quantity === s.bq) ? s.bq : 1;
      const variantId = variant?.id ?? autoBump.variantId;
      const custom = variantId !== autoBump.variantId || pieces > 1;
      return {
        addBump: s?.upsell === true,
        choice: custom ? { variantId, quantity: pieces } : null,
      };
    };
    const district = (v: unknown) => (typeof v === 'string' && DISTRICT_KEYS.has(v) ? v : null);
    const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
    /** a coupon code as typed in the frame (the API decides whether it applies) */
    const coupon = (v: unknown) =>
      typeof v === 'string' && /^[A-Z0-9_-]{1,40}$/i.test(v.trim()) ? v.trim().toUpperCase() : null;

    const onMessage = async (e: MessageEvent) => {
      const win = frame.current?.contentWindow;
      if (!win || e.source !== win) return;
      const m = e.data as FrameMessage;
      if (!m || typeof m.t !== 'string') return;
      const reply = (data: Record<string, unknown>) =>
        win.postMessage({ t: 'ehc:reply', id: m.id, ...data }, '*');

      if (m.t === 'ehc:pay') {
        const p = await paymentOptions();
        return reply({ wallets: wallets(p) });
      }
      if (m.t === 'ehc:quote') {
        const list = items(m.sel);
        if (!list) return reply({ error: 'এই প্যাকেজটি এখন পাওয়া যাচ্ছে না' });
        const ph = typeof m.phone === 'string' && /^01[3-9]\d{8}$/.test(m.phone) ? m.phone : null;
        const r = await quoteCheckout(
          list,
          district(m.district),
          coupon(m.coupon),
          ph,
          page.id,
          false,
          bumpOf(m.sel),
        );
        return reply('quote' in r ? { quote: r.quote } : { error: r.error });
      }
      if (m.t === 'ehc:otp') {
        // Fraud & security: text the code (the API checks the rule and rate-limits)
        const ph = typeof m.phone === 'string' && /^01[3-9]\d{8}$/.test(m.phone) ? m.phone : null;
        if (!ph) return reply({ error: 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন' });
        return reply(await sendCheckoutOtp(ph));
      }
      if (m.t === 'ehc:guess') {
        return reply({ district: guessDistrict(text(m.address, 300))?.district.key ?? null });
      }
      if (m.t === 'ehc:areas') {
        // "Mirpur, Dhaka" for the part being typed (none once it is already one of them)
        const address = text(m.address, 300);
        const typed = address.split(',').at(-1)?.trim().toLowerCase() ?? '';
        const found = suggestAreas(address);
        const done = found.some((x) => x.label.toLowerCase().endsWith(typed));
        return reply({
          list: done
            ? []
            : found.map((x) => ({
                area: x.area,
                name: x.district.name,
                bn: x.district.bn,
                key: x.district.key,
                address: applyAreaSuggestion(address, x),
              })),
        });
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
        // cash on delivery, or a Send Money wallet that is switched on (with its TrxID)
        const on = wallets(await paymentOptions()).map((w) => w.m as string);
        const pay = f.pay === 'cod' || on.includes(String(f.pay)) ? String(f.pay) : null;
        const trx = typeof f.trx === 'string' ? f.trx : '';
        if (!pay || (pay !== 'cod' && !TRX_ID_PATTERN.test(trx))) {
          return reply({ ok: false, error: 'পেমেন্ট মেথড আবার বেছে নিন' });
        }
        const r = await placeOrder({
          mode: 'buy_now',
          items: list,
          customerName: text(f.name, 120).trim(),
          phone: text(f.phone, 20),
          address: text(f.address, 300).trim(),
          district: d,
          couponCode: coupon(f.coupon),
          landingPageId: page.id,
          sessionKey: checkoutSessionKey() || null,
          paymentMethod: pay as 'cod' | 'bkash_manual' | 'nagad_manual',
          trxId: pay === 'cod' ? null : trx,
          otpCode: typeof f.otp === 'string' && /^\d{6}$/.test(f.otp) ? f.otp : null,
          addBump: bumpOf(m.sel)?.addBump ?? false,
          bumpChoice: bumpOf(m.sel)?.addBump ? (bumpOf(m.sel)?.choice ?? null) : null,
          note: text(f.note, 500).trim() || null,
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
  }, [
    autoBump,
    bundles,
    variants,
    maxQty,
    page.id,
    page.upsell,
    product.id,
    product.price,
    router,
  ]);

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
