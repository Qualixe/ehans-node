'use client';

import {
  type AreaSuggestion,
  applyAreaSuggestion,
  bumpNote,
  bundleDisplay,
  type CheckoutPaymentMethod,
  type CheckoutQuote,
  DISTRICTS,
  guessDistrict,
  MANUAL_ACCOUNT_KINDS,
  MAX_QUANTITY_PER_ITEM,
  type PostOfferChoice,
  type PublicLandingPage,
  type PublicPaymentOptions,
  type PublicStoreSettings,
  suggestAreas,
  TRX_ID_PATTERN,
} from '@ehans/shared';
import { useRouter } from 'next/navigation';
import {
  type FormEvent,
  Fragment,
  type ReactNode,
  useEffect,
  useRef,
  useState,
  useTransition,
} from 'react';
import {
  checkoutSessionKey,
  resetCheckoutSession,
  saveDraft,
} from '@/components/store/checkout/incomplete';
import {
  ORDER_RULES,
  confirmationUrl,
  normalizePhone,
} from '@/components/store/checkout/order-form';
import { BumpOptions, useBumpPick } from '@/components/store/checkout/bump-picker';
import { CouponBox } from '@/components/store/checkout/coupon-box';
import { PayBrand, WalletLogo } from '@/components/store/checkout/payment-choice';
import { bundlePiecesName } from '@/components/store/providers/cart-store';
import { placeOrder } from '@/lib/checkout-actions';
import { paymentOptions, quoteCheckout } from '@/lib/checkout-quote';
import { countLandingView } from '@/lib/landing-actions';
import { trackEvent } from '@/lib/tracking';
import { landingOptions, optionChips } from './variant-options';

/** "৳1,150" */
const tk = (n: number) => `৳${Math.round(n).toLocaleString('en-US')}`;
const BN = '০১২৩৪৫৬৭৮৯';
const bnDigits = (v: number | string) => String(v).replace(/\d/g, (d) => BN[Number(d)]!);
/** Bangla digits typed into the phone box become English ones. */
const enDigits = (v: string) => v.replace(/[০-৯]/g, (d) => String(BN.indexOf(d)));

const norm = (v: string) =>
  v
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^a-zঀ-৿]/g, '');
/** Dhaka first, then by Bangla name (the design's district list). */
const DISTRICT_LIST = [...DISTRICTS].sort((a, b) =>
  a.key === 'dhaka' ? -1 : b.key === 'dhaka' ? 1 : a.bn.localeCompare(b.bn, 'bn'),
);

/* ---------- icons (the design's) ---------- */
const Icon = ({ d, w = 2, className }: { d: ReactNode; w?: number; className?: string }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={w}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {d}
  </svg>
);
const PHONE_D = (
  <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" />
);
const CHECK_D = <path d="M20 6 9 17l-5-5" />;
const X_D = <path d="M18 6 6 18M6 6l12 12" />;
const NOTE_D = (
  <>
    <path d="M4 4h16v12H8l-4 4z" />
    <path d="M8 9h8M8 12h5" />
  </>
);
const CHEV_D = <path d="m6 9 6 6 6-6" />;
const COPY_D = (
  <>
    <rect x="9" y="9" width="12" height="12" rx="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </>
);
const BOLT = (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M13 2 3 14h8l-1 8 10-12h-8l1-8z" />
  </svg>
);
const CHIP_ICONS = [
  <g key="lock">
    <rect x="4" y="11" width="16" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </g>,
  <path key="arrows" d="M3 12h18M3 12l4-4M3 12l4 4M21 12l-4-4M21 12l-4 4" />,
  <path key="shield" d="M12 2 4 6v6c0 5 3.5 8.5 8 10 4.5-1.5 8-5 8-10V6z" />,
];
const WA_PATH =
  'M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35M12.05 21.5h-.01a9.4 9.4 0 0 1-4.8-1.32l-.34-.2-3.57.94.95-3.48-.22-.36a9.4 9.4 0 0 1-1.44-5.02c0-5.2 4.24-9.44 9.45-9.44 2.52 0 4.9.99 6.68 2.77a9.38 9.38 0 0 1 2.76 6.68c0 5.21-4.24 9.44-9.46 9.44m8.04-17.48A11.3 11.3 0 0 0 12.05.7C5.78.7.67 5.8.67 12.07c0 2 .52 3.96 1.52 5.69L.57 23.7l6.07-1.6a11.33 11.33 0 0 0 5.42 1.38h.01c6.27 0 11.38-5.1 11.38-11.38 0-3.04-1.18-5.9-3.33-8.05';

const WALLETS = {
  bkash_manual: { key: 'bkash', cls: 'bk', name: 'bKash', bn: 'বিকাশ' },
  nagad_manual: { key: 'nagad', cls: 'ng', name: 'Nagad', bn: 'নগদ' },
} as const;
type WalletMethod = keyof typeof WALLETS;
const WALLET_METHODS = Object.keys(WALLETS) as WalletMethod[];

/** Seconds left until midnight in Bangladesh (the daily offer). */
const secondsToMidnight = () => {
  const d = new Date(Date.now() + 6 * 3600_000);
  return 86_400 - (d.getUTCHours() * 3600 + d.getUTCMinutes() * 60 + d.getUTCSeconds());
};

function Countdown() {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(secondsToMidnight());
    const first = window.setTimeout(tick, 0);
    const t = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(t);
    };
  }, []);
  const two = (v: number | null) => (v === null ? '০০' : bnDigits(String(v).padStart(2, '0')));
  return (
    <div className="cdown">
      <span>অফার শেষ হতে বাকি</span>
      <b>{two(left === null ? null : Math.floor(left / 3600))}</b>:
      <b>{two(left === null ? null : Math.floor((left % 3600) / 60))}</b>:
      <b>{two(left === null ? null : left % 60)}</b>
    </div>
  );
}

/** YouTube / Facebook video (YouTube loads only when tapped). */
function Video({ url }: { url: string }) {
  const yt = url.match(
    /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/|embed\/))([\w-]{6,})/,
  )?.[1];
  const [playing, setPlaying] = useState(false);
  const fb = /facebook\.com|fb\.watch/.test(url);
  if (!yt && !fb) return null;
  return (
    <section className="sec">
      <div className="wrap">
        <span className="eyebrow">ভিডিও</span>
        <div className="sec-h rv">
          <h2>ভিডিওতে দেখুন</h2>
        </div>
        <div className="vid rv" onClick={() => setPlaying(true)}>
          {fb || playing ? (
            <iframe
              src={
                yt
                  ? `https://www.youtube-nocookie.com/embed/${yt}?autoplay=1&rel=0`
                  : `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false`
              }
              title="Product video"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            ></iframe>
          ) : (
            <>
              <img src={`https://i.ytimg.com/vi/${yt}/hqdefault.jpg`} alt="" loading="lazy" />
              <span className="play" aria-label="ভিডিও চালান">
                ▶
              </span>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

/** "Title — text" highlights become a card title and its line. */
const splitHighlight = (h: string): [string, string | null] => {
  const m = /^(.{2,60}?)\s+[—–-]\s+(.+)$/.exec(h) ?? /^(.{2,40}?):\s+(.+)$/.exec(h);
  return m ? [m[1]!, m[2]!] : [h, null];
};

type Choice = {
  key: string;
  qty: number;
  variantId: string | null;
  title: string;
  sub: string | null;
  price: number;
  compareAt: number | null;
  badge: string | null;
  img: string | null;
  soldOut: boolean;
};

/**
 * The landing page in the client's landing design (hero with packages, feature cards, the
 * checkout card with Send Money, order bump, help bar, sticky mobile bar), on the real
 * product, its bundles, the API's prices and the real order.
 */
export function LandingTemplate({
  page,
  store,
}: {
  page: PublicLandingPage;
  store: PublicStoreSettings;
}) {
  const router = useRouter();
  const product = page.product;
  const images = product.images.map((i) => i.url).filter(Boolean);
  const hasOptions = product.options.length > 0;
  const bundles = [...product.bundles].sort((a, b) => a.quantity - b.quantity);
  const [variantId, setVariantId] = useState<string | null>(
    hasOptions ? (product.variants.find((v) => v.stock > 0)?.id ?? null) : null,
  );
  const variant = product.variants.find((v) => v.id === variantId) ?? null;
  const unit = variant?.price ?? product.price;
  const unitWas = variant?.compareAtPrice ?? product.compareAtPrice;
  const stock = hasOptions ? (variant?.stock ?? 0) : product.stock;
  const maxQty = Math.max(1, Math.min(MAX_QUANTITY_PER_ITEM, stock || 1));
  const hero = page.heroImage ?? variant?.imageUrl ?? images[0] ?? null;

  // package cards: the product's bundles, else its variants, else the product itself
  const choices: Choice[] = bundles.length
    ? bundles.map((b, i) => {
        const show = bundleDisplay(unit, b);
        return {
          key: `b${b.quantity}`,
          qty: b.quantity,
          variantId,
          title: b.title,
          // the bundle's own text when the page shows it (older % bundles: per piece)
          sub: !page.showPackText
            ? null
            : (b.perPieceText ??
              (b.price === null && b.quantity > 1 ? `${tk(show.total / b.quantity)}/PCS` : null)),
          price: show.total,
          compareAt: show.compareAt,
          badge: b.badge,
          // the bundle's own picture, else the chosen variant's, else the product photos in turn
          img: b.image ?? variant?.imageUrl ?? images[i % Math.max(1, images.length)] ?? null,
          soldOut: false,
        };
      })
    : hasOptions
      ? product.variants.map((v) => ({
          key: v.id,
          qty: 1,
          variantId: v.id,
          title: v.title,
          sub: null,
          price: v.price,
          compareAt: v.compareAtPrice && v.compareAtPrice > v.price ? v.compareAtPrice : null,
          badge: null,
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
            price: product.price,
            compareAt: unitWas && unitWas > unit ? unitWas : null,
            badge: null,
            img: images[0] ?? null,
            soldOut: false,
          },
        ];
  const [packQty, setPackQty] = useState(
    () => (bundles.find((b) => b.isDefault) ?? bundles[0])?.quantity ?? 1,
  );
  const [qty, setQty] = useState(1); // no bundles: pieces
  const chosen =
    choices.find((c) =>
      bundles.length ? c.qty === packQty : hasOptions ? c.variantId === variantId : true,
    ) ?? choices[0]!;
  const pieces = bundles.length ? chosen.qty : Math.min(qty, maxQty);
  const pick = (c: Choice) => {
    if (c.soldOut) return;
    if (bundles.length) setPackQty(c.qty);
    else if (c.variantId) setVariantId(c.variantId);
  };

  const [values, setValues] = useState({ name: '', phone: '', address: '' });
  const [district, setDistrict] = useState('');
  const [distText, setDistText] = useState('');
  const [distOpen, setDistOpen] = useState(false);
  const [distAt, setDistAt] = useState(0);
  const [addrOpen, setAddrOpen] = useState(false);
  const [addrAt, setAddrAt] = useState(0);
  const distByHand = useRef(false);
  const [bad, setBad] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [addUpsell, setAddUpsell] = useState(false);
  // no hand-picked add-on: the checkout page's recommended product (the API's order bump)
  const autoBump = !page.upsell;
  const [bumpOn, setBumpOn] = useState(false);
  const [quote, setQuote] = useState<CheckoutQuote | null>(null);
  // the order bump's variant / pack (sent only once it is added)
  const bumpPicker = useBumpPick(autoBump ? (quote?.bump ?? null) : null);
  const bumpChoice = bumpOn ? (bumpPicker.pick?.choice ?? null) : null;
  const bumpChoiceKey = bumpChoice ? JSON.stringify(bumpChoice) : '';
  // the code being quoted, and the one the current quote was made with
  const [couponCode, setCouponCode] = useState<string | null>(null);
  const [quotedCode, setQuotedCode] = useState<string | null>(null);
  const [payments, setPayments] = useState<PublicPaymentOptions | null>(null);
  const [pay, setPay] = useState<'cod' | WalletMethod>('cod');
  const [trx, setTrx] = useState('');
  const [note, setNote] = useState('');
  const [noteOpen, setNoteOpen] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [placing, startPlacing] = useTransition();
  const [showBar, setShowBar] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const tracked = useRef(false);

  const phone = normalizePhone(values.phone);
  const quotePhone = ORDER_RULES.phone(values.phone) ? phone : null;
  const items = [
    { productId: product.id, variantId: hasOptions ? variantId : null, quantity: pieces },
    ...(addUpsell && page.upsell
      ? [{ productId: page.upsell.productId, variantId: page.upsell.variantId, quantity: 1 }]
      : []),
  ];
  const itemsKey = JSON.stringify(items);

  // one view per browser session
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

  // Send Money wallets switched on in Settings → Payments
  useEffect(() => {
    void paymentOptions().then(setPayments);
  }, []);

  // exact prices from the API (bundles, upsell, delivery by district and offers)
  useEffect(() => {
    let cancelled = false;
    const t = window.setTimeout(async () => {
      const r = await quoteCheckout(
        JSON.parse(itemsKey),
        district || null,
        couponCode,
        quotePhone,
        page.id,
        false,
        autoBump
          ? {
              addBump: bumpOn,
              choice: bumpChoiceKey ? (JSON.parse(bumpChoiceKey) as PostOfferChoice) : null,
            }
          : null,
      );
      if (cancelled) return;
      if ('quote' in r) {
        setQuote(r.quote);
        setQuotedCode(couponCode);
        // the offer went away (sold out, other package): it is no longer in the order
        if (!r.quote.bump) setBumpOn(false);
      } else setError(r.error);
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [itemsKey, district, couponCode, quotePhone, page.id, autoBump, bumpOn, bumpChoiceKey]);

  // the order panel's "Incomplete orders" once a valid phone is typed
  useEffect(() => {
    saveDraft({ ...values, district, items: JSON.parse(itemsKey) });
  }, [values, district, itemsKey]);

  // read the district from the address the shopper types (unless picked by hand)
  useEffect(() => {
    if (distByHand.current) return;
    const t = window.setTimeout(() => {
      const g = guessDistrict(values.address);
      if (g && g.district.key !== district) {
        setDistrict(g.district.key);
        setDistText(g.district.bn);
      }
    }, 350);
    return () => window.clearTimeout(t);
  }, [values.address, district]);

  // reveal on scroll + the mobile bar (hidden over the order section)
  useEffect(() => {
    root.current?.classList.add('js'); // reveal animations only once scripts run
    const els = document.querySelectorAll('.lpd .rv');
    let io: IntersectionObserver | null = null;
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(
        (es) =>
          es.forEach((en) => {
            if (en.isIntersecting) {
              en.target.classList.add('in');
              observer.unobserve(en.target);
            }
          }),
        { rootMargin: '0px 0px -8% 0px' },
      );
      els.forEach((el) => observer.observe(el));
      io = observer;
    } else els.forEach((el) => el.classList.add('in'));
    const order = document.getElementById('order');
    const onScroll = () => {
      if (!order) return;
      const r = order.getBoundingClientRect();
      setShowBar(!(r.top < window.innerHeight * 0.85 && r.bottom > 0));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => {
      io?.disconnect();
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  /* ---------- prices (the API's once quoted) ---------- */
  const main = quote?.lines.find((l) => l.productId === product.id);
  const packPrice = main
    ? main.lineSubtotal - main.lineDiscount
    : bundles.length
      ? chosen.price
      : unit * pieces;
  const wasEach = unitWas && unitWas > unit ? unitWas : null;
  const packWas = bundles.length ? chosen.compareAt : wasEach ? wasEach * pieces : null;
  const saving = packWas && packWas > packPrice ? packWas - packPrice : 0;
  const savePercent = packWas && saving ? Math.round((saving / packWas) * 100) : 0;
  const upsellPrice = addUpsell && page.upsell ? page.upsell.price : 0;
  const bump = autoBump ? (quote?.bump ?? null) : null;
  const offer = page.upsell
    ? {
        name: page.upsell.name,
        image: page.upsell.image,
        price: page.upsell.price,
        compareAt: page.upsell.compareAtPrice,
        qty: 1,
        on: addUpsell,
        set: setAddUpsell,
      }
    : bump
      ? (() => {
          // the shopper's pick (variant, pack); the API prices the order line again
          const pick = bumpPicker.pick;
          const title = pick?.title ?? bump.variantTitle;
          const price = pick?.price ?? bump.price;
          const was = pick?.compareAt ?? bump.compareAt;
          return {
            name: title ? `${bump.name} (${title})` : bump.name,
            image: pick?.image ?? bump.image,
            price,
            compareAt: was > price ? was : null,
            qty: pick?.quantity ?? 1,
            on: bumpOn,
            set: setBumpOn,
          };
        })()
      : null;
  const subtotal = quote ? quote.subtotal - quote.bundleDiscount : packPrice + upsellPrice;
  const otherDiscount = quote ? quote.discount - quote.bundleDiscount : 0;
  const zone = district ? (quote?.zone ?? null) : null;
  const shipping = zone ? (quote?.shipping ?? 0) : null;
  const total = quote?.total ?? subtotal;

  /* ---------- payment ---------- */
  const wallets = WALLET_METHODS.filter((m) => payments?.manual[WALLETS[m].key]);
  // Fraud & security: a risky number pays first (no cash on delivery)
  const adv = quote?.advanceRequired ?? null;
  const method: CheckoutPaymentMethod =
    wallets.find((m) => m === pay) ?? (adv ? (wallets[0] ?? 'cod') : 'cod');
  const wallet = method === 'bkash_manual' || method === 'nagad_manual' ? WALLETS[method] : null;
  const account = wallet ? (payments?.manual[wallet.key] ?? null) : null;

  const copy = async (what: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      return;
    }
    setCopied(what);
    window.setTimeout(() => setCopied(null), 1500);
  };

  /* ---------- district picker (Bangla or English typing) ---------- */
  const q = norm(distText);
  const picked = DISTRICTS.find((d) => d.key === district);
  const distShown =
    q && picked?.bn !== distText
      ? DISTRICT_LIST.filter((d) => norm(d.bn).includes(q) || norm(d.name).includes(q))
      : DISTRICT_LIST;
  const chooseDistrict = (key: string) => {
    const d = DISTRICTS.find((x) => x.key === key);
    if (!d) return;
    distByHand.current = true;
    setDistrict(d.key);
    setDistText(d.bn);
    setDistOpen(false);
    if (bad === 'district') setBad(null);
    setError(null);
  };

  /* ---------- address suggestions ("Mirpur, Dhaka", as the checkout page) ---------- */
  const areas = addrOpen ? suggestAreas(values.address) : [];
  const typedPart = values.address.split(',').at(-1)?.trim().toLowerCase() ?? '';
  const showAreas =
    areas.length > 0 && !areas.some((x) => x.label.toLowerCase().endsWith(typedPart));
  const pickArea = (a: AreaSuggestion) => {
    set('address', applyAreaSuggestion(values.address, a));
    chooseDistrict(a.district.key);
    setAddrOpen(false);
  };

  const set = (k: keyof typeof values, v: string) => {
    setValues((s) => ({ ...s, [k]: k === 'phone' ? enDigits(v).replace(/[^0-9+]/g, '') : v }));
    if (bad === k) setBad(null);
    setError(null);
  };
  const onFocusForm = () => {
    if (tracked.current) return;
    tracked.current = true;
    trackEvent('InitiateCheckout', {
      value: packPrice,
      contentIds: [product.id],
      numItems: pieces,
    });
  };

  const fail = (field: string, msg: string) => {
    setBad(field);
    setError(msg);
    document.getElementById(`lpd-${field}`)?.focus();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ORDER_RULES.name(values.name)) return fail('name', 'অনুগ্রহ করে আপনার নাম লিখুন');
    if (!ORDER_RULES.phone(values.phone)) return fail('phone', 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন');
    if (!ORDER_RULES.address(values.address)) return fail('address', 'অনুগ্রহ করে সম্পূর্ণ ঠিকানা লিখুন');
    if (!district) return fail('district', 'লিস্ট থেকে আপনার জেলা বেছে নিন');
    if (hasOptions && !variantId) return setError('একটি অপশন বেছে নিন');
    if (wallet && !TRX_ID_PATTERN.test(trx))
      return fail('trx', 'পেমেন্টের পর পাওয়া ট্রানজেকশন আইডি (TrxID) লিখুন');
    setError(null);
    startPlacing(async () => {
      const r = await placeOrder({
        mode: 'buy_now',
        items,
        customerName: values.name.trim(),
        phone,
        address: values.address.trim(),
        district,
        couponCode: quote?.coupon?.code ?? null,
        landingPageId: page.id,
        sessionKey: checkoutSessionKey() || null,
        paymentMethod: method,
        trxId: wallet ? trx : null,
        addBump: bumpOn && Boolean(bump),
        bumpChoice: bumpOn && bump ? bumpChoice : null,
        note: note.trim() || null,
      });
      if ('errors' in r) {
        setError(r.errors[0] ?? 'অর্ডার করা যায়নি। আবার চেষ্টা করুন বা আমাদের কল করুন।');
        return;
      }
      resetCheckoutSession();
      router.push(confirmationUrl(r.order));
    });
  };

  const chips = page.highlights
    .map((h) => splitHighlight(h)[0])
    .filter((h) => h.length <= 24)
    .slice(0, 3);
  const cards = page.highlights.map((h, i) => {
    const [title, text] = splitHighlight(h);
    return { title, text, img: images[(i + 1) % Math.max(1, images.length)] ?? null };
  });
  const tel = `tel:${store.phone.replace(/[^\d+]/g, '')}`;
  const wa = store.whatsapp.replace(/\D/g, '');
  const waText = encodeURIComponent(`আসসালামু আলাইকুম, আমি ${product.name} অর্ডার করতে চাই।`);
  const packCards = choices.length > 0; // the file always shows the package cards
  // the order line shows the chosen option's own picture, else the card's
  const lineImg = variant?.imageUrl ?? chosen.img ?? hero;

  return (
    <div ref={root} className="lpd">
      <div className="strip">
        {page.offerText ?? 'সারা বাংলাদেশে ক্যাশ অন ডেলিভারি — পণ্য দেখে টাকা দিন'}
      </div>
      <header className="hd">
        <div className="wrap">
          <a className="logo" href="#top" aria-label={store.name}>
            <img src={store.logo} alt={store.name} height="32" />
          </a>
          <div className="hd-r">
            <a className="call" href={tel}>
              <Icon d={PHONE_D} />
              <span className="num">{store.phone}</span>
            </a>
            <a className="btn btn-red hd-cta" href="#order">
              {page.ctaText}
            </a>
          </div>
        </div>
      </header>

      <main id="top">
        <section className="hero">
          <div className="wrap hero-grid">
            <div className="stage">
              <div className="disc"></div>
              {hero ? (
                <img src={hero} alt={product.name} width="800" height="800" fetchPriority="high" />
              ) : null}
              {savePercent ? (
                <div className="tag50">
                  <div>
                    <b className="num">{savePercent}%</b>
                    <small>ছাড়</small>
                  </div>
                </div>
              ) : null}
              {chips.map((c, i) => (
                <span key={c} className={`chip c${i + 1}`}>
                  <i>
                    <Icon w={2.4} d={CHIP_ICONS[i]} />
                  </i>
                  {c}
                </span>
              ))}
            </div>
            <div className="copy">
              <span className="kicker">
                <span>অফার</span>
                {product.name}
              </span>
              <h1>{page.headline}</h1>
              {page.subheadline ? <p className="pname">{page.subheadline}</p> : null}
              <div className="price">
                <b className="num">{tk(packPrice)}</b>
                {packWas && saving ? (
                  <>
                    <s className="num">{tk(packWas)}</s>
                    <em>{tk(saving)} সাশ্রয়</em>
                  </>
                ) : null}
              </div>
              {page.showCountdown ? <Countdown /> : null}
              {packCards ? (
                <>
                  <p className="hp-lbl">প্যাকেজ বেছে নিন</p>
                  <div className="hpacks">
                    {choices.map((c) => (
                      <button
                        key={c.key}
                        type="button"
                        className={c.key === chosen.key ? 'hpack on' : 'hpack'}
                        aria-pressed={c.key === chosen.key}
                        disabled={c.soldOut}
                        onClick={() => pick(c)}
                      >
                        {c.badge ? <span className="pop">{c.badge}</span> : null}
                        {c.img ? <img src={c.img} alt="" /> : null}
                        <span className="t">{c.title}</span>
                        <span className="num">{c.soldOut ? 'স্টক শেষ' : tk(c.price)}</span>
                      </button>
                    ))}
                  </div>
                </>
              ) : null}
              <div className="hero-cta">
                <a className="btn btn-red satin" href="#order">
                  {page.ctaText} <Icon w={2.4} d={<path d="M5 12h14M13 6l6 6-6 6" />} />
                </a>
              </div>
              <div className="assure">
                {['ক্যাশ অন ডেলিভারি', 'দেখে নিয়ে টাকা দিন', 'সারা দেশে ডেলিভারি'].map((t) => (
                  <span key={t}>
                    <Icon w={2.4} d={CHECK_D} />
                    {t}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>

        {cards.length ? (
          <section className="sec">
            <div className="wrap">
              <span className="eyebrow">কেন এই পণ্য</span>
              <div className="sec-h rv">
                <h2>কেন সবাই এটা পছন্দ করছে</h2>
              </div>
              <div className="fcards">
                {cards.map((c) => (
                  <div key={c.title} className="fcard rv">
                    {c.img ? (
                      <div className="fph">
                        <img src={c.img} alt={c.title} loading="lazy" width="800" height="800" />
                      </div>
                    ) : null}
                    <div className="ftx">
                      <h3>{c.title}</h3>
                      {c.text ? <p>{c.text}</p> : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {page.bodyHtml ? (
          <section className="sec cream">
            <div className="wrap">
              {/* sanitized by the API (same allowlist as product descriptions) */}
              <div className="rich rv" dangerouslySetInnerHTML={{ __html: page.bodyHtml }} />
            </div>
          </section>
        ) : null}

        {page.videoUrl ? <Video url={page.videoUrl} /> : null}

        {page.showReviews && page.reviews.length ? (
          <section className="sec cream">
            <div className="wrap">
              <span className="eyebrow">রিভিউ</span>
              <div className="sec-h rv">
                <h2>গ্রাহকরা যা বলছেন</h2>
              </div>
              <div className="revs">
                {page.reviews.slice(0, 6).map((r, i) => (
                  <figure key={i} className="rev rv">
                    <span className="stars" aria-label={`${r.rating} / 5`}>
                      {'★'.repeat(r.rating)}
                      <i>{'★'.repeat(Math.max(0, 5 - r.rating))}</i>
                    </span>
                    <blockquote>{r.body}</blockquote>
                    <figcaption>{r.name}</figcaption>
                  </figure>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        <section className="order" id="order">
          <div className="wrap">
            <div className="sec-h">
              <span className="co-pill">
                <Icon
                  w={2.2}
                  d={
                    <>
                      <circle cx="9" cy="21" r="1" />
                      <circle cx="20" cy="21" r="1" />
                      <path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6" />
                    </>
                  }
                />
                চেকআউট
              </span>
              <h2>অর্ডার করতে ফর্মটি পূরণ করুন</h2>
              <p>কোনো অগ্রিম টাকা লাগবে না — পণ্য হাতে পেয়ে পরিশোধ করুন</p>
            </div>
            <form className="o-grid" onSubmit={submit} onFocus={onFocusForm} noValidate>
              <div className="card">
                {packCards ? (
                  <>
                    <p className="lbl">প্যাকেজ বেছে নিন</p>
                    <div className="packs">
                      {choices.map((c) => (
                        <button
                          key={c.key}
                          type="button"
                          className={c.key === chosen.key ? 'pack on' : 'pack'}
                          aria-pressed={c.key === chosen.key}
                          disabled={c.soldOut}
                          onClick={() => pick(c)}
                        >
                          {c.badge ? (
                            <span className="ptag">
                              {/^[\p{L}\p{N}]/u.test(c.badge) ? BOLT : null}
                              {c.badge}
                            </span>
                          ) : null}
                          <span className="dot"></span>
                          {c.img ? <img src={c.img} alt="" /> : null}
                          <span className="t">
                            <span className="nm">{c.title}</span>
                            {c.soldOut ? (
                              <span className="sub">স্টক শেষ</span>
                            ) : c.sub ? (
                              <span className="sub num">{c.sub}</span>
                            ) : null}
                          </span>
                          <span className="p num">
                            {c.compareAt && c.compareAt > c.price ? <s>{tk(c.compareAt)}</s> : null}
                            <b>{tk(c.price)}</b>
                          </span>
                        </button>
                      ))}
                    </div>
                  </>
                ) : null}
                {hasOptions && bundles.length ? (
                  <>
                    {product.options.length === 1 ? (
                      <p className="lbl">{product.options[0]!.name}</p>
                    ) : null}
                    {/* each option as the product page shows it: buttons, colours or pictures;
                        with several options each row has its own heading */}
                    {landingOptions(product.options, product.variants).map((values, i) => (
                      <Fragment key={product.options[i]!.name}>
                        {product.options.length > 1 ? (
                          <p className="lbl">{product.options[i]!.name}</p>
                        ) : null}
                        <div className="vopts">
                          {optionChips(values, i, product.variants, variant).map((c) => (
                            <button
                              key={c.value}
                              type="button"
                              className={
                                [c.on ? 'on' : '', c.color ? 'sw' : c.image ? 'im' : '']
                                  .filter(Boolean)
                                  .join(' ') || undefined
                              }
                              aria-pressed={c.on}
                              aria-label={c.color || c.image ? c.value : undefined}
                              title={c.color || c.image ? c.value : undefined}
                              disabled={!c.target}
                              onClick={() => c.target && setVariantId(c.target)}
                            >
                              {c.color ? (
                                <span className="s" style={{ background: c.color }}></span>
                              ) : c.image ? (
                                <img src={c.image} alt="" />
                              ) : (
                                c.value
                              )}
                            </button>
                          ))}
                        </div>
                      </Fragment>
                    ))}
                  </>
                ) : null}
                {!bundles.length && !hasOptions ? (
                  <>
                    <p className="lbl">পরিমাণ</p>
                    <div className="qty">
                      <button
                        type="button"
                        aria-label="কমান"
                        disabled={pieces <= 1}
                        onClick={() => setQty(Math.max(1, pieces - 1))}
                      >
                        −
                      </button>
                      <b className="num">{pieces}</b>
                      <button
                        type="button"
                        aria-label="বাড়ান"
                        disabled={pieces >= maxQty}
                        onClick={() => setQty(Math.min(maxQty, pieces + 1))}
                      >
                        +
                      </button>
                    </div>
                  </>
                ) : null}
                <p className="lbl">আপনার তথ্য দিন</p>
                <div className="fields">
                  <span className="inp">
                    <Icon
                      w={1.9}
                      d={
                        <>
                          <circle cx="12" cy="8" r="4" />
                          <path d="M4 21a8 8 0 0 1 16 0" />
                        </>
                      }
                    />
                    <input
                      id="lpd-name"
                      className={bad === 'name' ? 'bad' : undefined}
                      autoComplete="shipping name"
                      aria-label="আপনার নাম"
                      placeholder="আপনার পূর্ণ নাম"
                      maxLength={120}
                      value={values.name}
                      onChange={(e) => set('name', e.target.value)}
                    />
                  </span>
                  <span className="inp">
                    <Icon w={1.9} d={PHONE_D} />
                    <input
                      id="lpd-phone"
                      className={bad === 'phone' ? 'bad' : undefined}
                      type="tel"
                      inputMode="numeric"
                      autoComplete="shipping tel"
                      maxLength={14}
                      aria-label="মোবাইল নম্বর"
                      placeholder="মোবাইল নম্বর (01XXXXXXXXX)"
                      value={values.phone}
                      onChange={(e) => set('phone', e.target.value)}
                    />
                  </span>
                  <div className={showAreas ? 'cb open' : 'cb'}>
                    <span className="inp">
                      <Icon
                        w={1.9}
                        d={
                          <>
                            <path d="M3 10.5 12 3l9 7.5" />
                            <path d="M5 9v12h14V9" />
                            <path d="M10 21v-6h4v6" />
                          </>
                        }
                      />
                      <input
                        id="lpd-address"
                        className={bad === 'address' ? 'bad' : undefined}
                        autoComplete="shipping street-address"
                        aria-label="সম্পূর্ণ ঠিকানা"
                        placeholder="সম্পূর্ণ ঠিকানা (বাসা, রোড, এলাকা, থানা)"
                        maxLength={300}
                        value={values.address}
                        role="combobox"
                        aria-expanded={showAreas}
                        aria-controls="lpd-addr-list"
                        aria-autocomplete="list"
                        onChange={(e) => {
                          set('address', e.target.value);
                          setAddrOpen(true);
                          setAddrAt(0);
                        }}
                        onFocus={() => setAddrOpen(true)}
                        onBlur={() => setAddrOpen(false)}
                        onKeyDown={(e) => {
                          if (!showAreas) return;
                          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                            e.preventDefault();
                            const n = areas.length;
                            setAddrAt((i) => (i + (e.key === 'ArrowDown' ? 1 : n - 1)) % n);
                          } else if (e.key === 'Enter') {
                            e.preventDefault();
                            pickArea(areas[Math.min(addrAt, areas.length - 1)]!);
                          } else if (e.key === 'Escape') setAddrOpen(false);
                        }}
                      />
                    </span>
                    {showAreas ? (
                      <ul className="cb-list" id="lpd-addr-list" role="listbox">
                        {areas.map((a, i) => (
                          <li
                            key={a.label}
                            role="option"
                            aria-selected={i === addrAt}
                            className={i === addrAt ? 'act' : undefined}
                            // mousedown: before the input's blur closes the list
                            onMouseDown={(e) => {
                              e.preventDefault();
                              pickArea(a);
                            }}
                            onMouseEnter={() => setAddrAt(i)}
                          >
                            <span>
                              {a.area ? <b>{a.area}</b> : null}
                              {a.area ? `, ${a.district.name}` : <b>{a.district.name}</b>}
                            </span>
                            <small>{a.district.bn}</small>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                  <div className={distOpen ? 'cb open' : 'cb'}>
                    <span className="inp">
                      <Icon
                        w={1.9}
                        d={
                          <>
                            <path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z" />
                            <circle cx="12" cy="9" r="2.5" />
                          </>
                        }
                      />
                      <input
                        id="lpd-district"
                        className={
                          [bad === 'district' ? 'bad' : '', !district || zone ? 'chip-on' : '']
                            .filter(Boolean)
                            .join(' ') || undefined
                        }
                        role="combobox"
                        aria-label="জেলা"
                        aria-expanded={distOpen}
                        aria-controls="lpd-dist-list"
                        aria-autocomplete="list"
                        autoComplete="shipping address-level2"
                        placeholder="জেলা"
                        value={distText}
                        onFocus={(e) => {
                          e.target.select();
                          setDistOpen(true);
                          setDistAt(0);
                        }}
                        onChange={(e) => {
                          setDistText(e.target.value);
                          setDistrict('');
                          setDistOpen(true);
                          setDistAt(0);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'ArrowDown') {
                            e.preventDefault();
                            setDistOpen(true);
                            setDistAt((i) => Math.min(i + 1, distShown.length - 1));
                          } else if (e.key === 'ArrowUp') {
                            e.preventDefault();
                            setDistAt((i) => Math.max(i - 1, 0));
                          } else if (e.key === 'Enter' && distOpen) {
                            const d = distShown[distAt];
                            if (d) {
                              e.preventDefault();
                              chooseDistrict(d.key);
                            }
                          } else if (e.key === 'Escape') setDistOpen(false);
                        }}
                        onBlur={() => {
                          window.setTimeout(() => setDistOpen(false), 120);
                          const n = norm(distText);
                          const hit = n
                            ? DISTRICTS.find((d) => norm(d.bn) === n || norm(d.name) === n)
                            : undefined;
                          if (hit && hit.key !== district) chooseDistrict(hit.key);
                        }}
                      />
                      <span className={district ? 'dchip' : 'dchip wait'} aria-live="polite">
                        {!district ? (
                          'চার্জ অটো বসবে'
                        ) : zone && shipping !== null ? (
                          <>
                            <Icon w={2.6} d={CHECK_D} />
                            {zone === 'inside_dhaka' ? 'ঢাকার ভিতরে' : 'ঢাকার বাইরে'} ·{' '}
                            <b className="num">{shipping ? tk(shipping) : 'ফ্রি'}</b>
                          </>
                        ) : null}
                      </span>
                      <Icon className="chev" w={2.2} d={CHEV_D} />
                    </span>
                    {distOpen ? (
                      <ul className="cb-list" id="lpd-dist-list" role="listbox">
                        {distShown.length ? (
                          distShown.map((d, i) => (
                            <li
                              key={d.key}
                              role="option"
                              aria-selected={d.key === district}
                              className={i === distAt ? 'act' : undefined}
                              onMouseDown={(e) => {
                                e.preventDefault();
                                chooseDistrict(d.key);
                              }}
                            >
                              <span>{d.bn}</span>
                              <small>{d.name}</small>
                            </li>
                          ))
                        ) : (
                          <li className="none">কিছু পাওয়া যায়নি — বানান চেক করুন</li>
                        )}
                      </ul>
                    ) : null}
                  </div>
                  {!zone ? (
                    <p className="c-hint">
                      <span>
                        ঢাকার ভিতরে <b className="num">{tk(store.deliveryInsideDhaka)}</b> · ঢাকার
                        বাইরে <b className="num">{tk(store.deliveryOutsideDhaka)}</b> — জেলা দিলে
                        চার্জ অটো বসবে
                      </span>
                    </p>
                  ) : null}
                  {noteOpen ? (
                    <span className="inp has-x">
                      <Icon w={1.9} d={NOTE_D} />
                      <input
                        id="lpd-note"
                        aria-label="অর্ডার নোট"
                        placeholder="অর্ডার নোট (ঐচ্ছিক)"
                        maxLength={500}
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                      />
                      <button
                        type="button"
                        className="inp-x"
                        aria-label="নোট বাদ দিন"
                        onClick={() => {
                          setNote('');
                          setNoteOpen(false);
                        }}
                      >
                        <Icon w={2.4} d={X_D} />
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="add-note"
                      onClick={() => {
                        setNoteOpen(true);
                        window.setTimeout(() => document.getElementById('lpd-note')?.focus(), 0);
                      }}
                    >
                      + নোট যোগ করুন
                    </button>
                  )}
                </div>
                {/* the file always shows the payment block */}
                <div className="sep"></div>
                <p className="lbl">পেমেন্ট মেথড</p>
                <div className="pays">
                  {!adv ? (
                    <label className={method === 'cod' ? 'pay full on' : 'pay full'}>
                      <input
                        type="radio"
                        name="pay"
                        value="cod"
                        checked={method === 'cod'}
                        onChange={() => setPay('cod')}
                      />
                      <span className="dot"></span>
                      <span className="pn">
                        <b>ক্যাশ অন ডেলিভারি</b>
                        <small>পণ্য হাতে পেয়ে টাকা দিন</small>
                      </span>
                    </label>
                  ) : null}
                  {wallets.map((m) => (
                    <label key={m} className={method === m ? 'pay on' : 'pay'}>
                      <input
                        type="radio"
                        name="pay"
                        value={m}
                        checked={method === m}
                        onChange={() => setPay(m)}
                      />
                      <span className="dot"></span>
                      <PayBrand brand={WALLETS[m].key} name={WALLETS[m].name} />
                    </label>
                  ))}
                </div>
                {adv ? (
                  <p className="c-hint">
                    <span>এই নম্বরে অর্ডারের জন্য আগে পেমেন্ট করতে হবে।</span>
                  </p>
                ) : null}
                {wallet && account ? (
                  <div className={wallet.cls === 'ng' ? 'wal ng' : 'wal'}>
                    <div className="wal-h">
                      <span className={`pm-logo ${wallet.cls}`}>
                        <WalletLogo wallet={wallet.key} alt={wallet.bn} />
                      </span>
                      <span>
                        <b>{wallet.bn}ে পেমেন্ট করুন</b>
                        <small>
                          {MANUAL_ACCOUNT_KINDS[account.kind].action} করুন, তারপর ট্রানজেকশন আইডি দিন
                        </small>
                      </span>
                    </div>
                    <div className="wal-r">
                      <span>পরিমাণ</span>
                      <b className={zone ? 'num' : 'num pend'}>
                        {zone ? tk(total) : 'আগে জেলা বেছে নিন'}
                      </b>
                      <button
                        type="button"
                        className={copied === 'amt' ? 'cp done' : 'cp'}
                        disabled={!zone}
                        onClick={() => void copy('amt', String(Math.round(total)))}
                      >
                        <Icon d={COPY_D} />
                        <span>{copied === 'amt' ? 'কপি ✓' : 'কপি'}</span>
                      </button>
                    </div>
                    <div className="wal-r">
                      <span>
                        {wallet.bn} নম্বর ({MANUAL_ACCOUNT_KINDS[account.kind].bn})
                      </span>
                      <b className="num">{account.number}</b>
                      <button
                        type="button"
                        className={copied === 'num' ? 'cp done' : 'cp'}
                        onClick={() => void copy('num', account.number)}
                      >
                        <Icon d={COPY_D} />
                        <span>{copied === 'num' ? 'কপি ✓' : 'কপি'}</span>
                      </button>
                    </div>
                    <label className="wal-tx">
                      <span>ট্রানজেকশন আইডি (TrxID)</span>
                      <input
                        id="lpd-trx"
                        className={bad === 'trx' ? 'bad' : undefined}
                        autoComplete="off"
                        autoCapitalize="characters"
                        maxLength={20}
                        placeholder="যেমন: 9BX7K2M4QA"
                        value={trx}
                        onChange={(e) => {
                          setTrx(e.target.value.replace(/[^a-z0-9]/gi, '').toUpperCase());
                          if (bad === 'trx') setBad(null);
                          setError(null);
                        }}
                      />
                    </label>
                  </div>
                ) : null}
              </div>

              <div className="card sum">
                <p className="lbl">আপনার অর্ডার</p>
                <div className="items">
                  <div className="it">
                    <span className="th">
                      {lineImg ? <img src={lineImg} alt="" /> : null}
                      <span className="q">{pieces}</span>
                    </span>
                    <span className="nm">
                      {product.name}
                      <small>
                        {[
                          bundles.length ? bundlePiecesName(chosen.title, chosen.qty) : null,
                          variant?.title,
                        ]
                          .filter(Boolean)
                          .join(' · ') || `${pieces} পিস`}
                      </small>
                    </span>
                    <span className="pr num">{tk(packPrice)}</span>
                    <button type="button" className="rm ghost" tabIndex={-1} aria-hidden="true">
                      <Icon w={2.6} d={X_D} />
                    </button>
                  </div>
                  {offer?.on ? (
                    <div className="it">
                      <span className="th">
                        {offer.image ? <img src={offer.image} alt="" /> : null}
                        <span className="q">{offer.qty}</span>
                      </span>
                      <span className="nm">
                        {offer.name}
                        <small>স্পেশাল অফার</small>
                      </span>
                      <span className="pr num">{tk(offer.price)}</span>
                      <button
                        type="button"
                        className="rm"
                        aria-label="অফারটা সরান"
                        onClick={() => offer.set(false)}
                      >
                        <Icon w={2.6} d={X_D} />
                      </button>
                    </div>
                  ) : null}
                </div>
                {quote ? (
                  <CouponBox
                    look="qc"
                    code={couponCode}
                    applied={quote.coupon ?? null}
                    error={quote.couponError ?? null}
                    checking={couponCode !== null && quotedCode !== couponCode}
                    onApply={setCouponCode}
                    onRemove={() => setCouponCode(null)}
                  />
                ) : null}
                <div className="rows">
                  <div className="row">
                    <span>Subtotal</span>
                    <span className="num">{tk(subtotal)}</span>
                  </div>
                  {otherDiscount > 0 ? (
                    <div className="row">
                      <span>{quote?.coupon ? `Coupon (${quote.coupon.code})` : 'Discount'}</span>
                      <span className="num">−{tk(otherDiscount)}</span>
                    </div>
                  ) : null}
                  <div className="row">
                    <span>Delivery charge</span>
                    {shipping === null ? (
                      <span className="pend">Select district</span>
                    ) : (
                      <span className="num">{shipping ? tk(shipping) : 'Free'}</span>
                    )}
                  </div>
                  <div className="row tot">
                    <span>
                      Total
                      {shipping === null ? <small>Excluding delivery charge</small> : null}
                    </span>
                    <span className="num">{tk(total)}</span>
                  </div>
                </div>
                {offer ? (
                  <div className={offer.on ? 'bump on' : 'bump'}>
                    <svg className="ants" aria-hidden="true">
                      <rect x="1" y="1" rx="13" ry="13" />
                    </svg>
                    <div className="bump-body">
                      {offer.image ? (
                        <div className="bump-img">
                          <img src={offer.image} alt={offer.name} />
                        </div>
                      ) : null}
                      <div>
                        <b>{offer.name}</b>
                        <div className="bp num">
                          {offer.compareAt ? <s>{tk(offer.compareAt)}</s> : null}
                          <strong>{tk(offer.price)}</strong>
                        </div>
                        <small>{bumpNote(store.bumpNote, page.upsell ? null : bump?.note)}</small>
                      </div>
                    </div>
                    {bump && !page.upsell ? <BumpOptions bump={bump} picker={bumpPicker} /> : null}
                    <div className="bump-act">
                      {offer.on ? (
                        <div className="bump-done fade">
                          <span>
                            <Icon w={3} d={CHECK_D} />
                            অ্যাড হয়ে গেছে
                          </span>
                          <button
                            type="button"
                            className="bump-rm"
                            aria-label="নিব না, রিমুভ করুন"
                            onClick={() => offer.set(false)}
                          >
                            <Icon w={2.4} d={X_D} />
                            রিমুভ
                          </button>
                        </div>
                      ) : (
                        <button type="button" className="bump-yes" onClick={() => offer.set(true)}>
                          <span className="box"></span>হ্যাঁ, আমি এটাও নিতে চাই
                        </button>
                      )}
                    </div>
                  </div>
                ) : null}
                {error ? (
                  <div className="err" role="alert">
                    {error}
                  </div>
                ) : null}
                <button type="submit" className="btn btn-red submit satin" disabled={placing}>
                  {BOLT}
                  {placing ? 'অর্ডার হচ্ছে…' : `অর্ডার কনফার্ম করুন · ${tk(total)}`}
                </button>
                <p className="note">অর্ডারের পর আমাদের প্রতিনিধি কল করে কনফার্ম করবেন</p>
              </div>
            </form>
          </div>
        </section>

        {page.faqs.length ? (
          <section className="sec cream">
            <div className="wrap">
              <span className="eyebrow">প্রশ্ন ও উত্তর</span>
              <div className="sec-h rv">
                <h2>সাধারণ জিজ্ঞাসা</h2>
              </div>
              <div className="faq rv">
                {page.faqs.map((f) => (
                  <details key={f.question}>
                    <summary>
                      {f.question}
                      <Icon w={2.2} d={CHEV_D} />
                    </summary>
                    <p>{f.answer}</p>
                  </details>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        <section className="help">
          <div className="wrap">
            <div className="hbar">
              <span className="hb-ic">
                {page.showWhatsapp && wa ? (
                  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d={WA_PATH} />
                  </svg>
                ) : (
                  <Icon d={PHONE_D} />
                )}
              </span>
              <span className="hb-tx">
                <b>অর্ডার করতে সমস্যা হচ্ছে?</b>
                <small>আমাদের সাথে যোগাযোগ করুন, আমরা সাহায্য করতে প্রস্তুত</small>
              </span>
              <span className="hb-acts">
                {page.showWhatsapp && wa ? (
                  <a
                    className="hb-wa"
                    href={`https://wa.me/${wa}?text=${waText}`}
                    target="_blank"
                    rel="noopener"
                  >
                    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path d={WA_PATH} />
                    </svg>
                    WhatsApp করুন
                  </a>
                ) : null}
                <a
                  className="hb-call"
                  href={tel}
                  aria-label={`কল করুন ${store.phone}`}
                  title={`কল করুন ${store.phone}`}
                >
                  <Icon d={PHONE_D} />
                </a>
              </span>
            </div>
          </div>
        </section>
      </main>

      <footer className="ft">
        <div className="wrap">
          <small>© {store.name} — All Rights Reserved.</small>
        </div>
      </footer>

      <div className={showBar ? 'mbar show' : 'mbar'}>
        <div className="pr num">
          <b>{tk(packPrice)}</b>
          {packWas && saving ? <s>{tk(packWas)}</s> : null}
        </div>
        <a className="btn btn-red satin" href="#order">
          {page.ctaText}
        </a>
      </div>
    </div>
  );
}
