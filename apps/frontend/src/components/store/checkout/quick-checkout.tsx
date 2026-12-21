'use client';

import {
  type AreaSuggestion,
  advanceFor,
  applyAreaSuggestion,
  bumpNote,
  type CheckoutItemInput,
  type CheckoutPaymentMethod,
  type CheckoutQuote,
  DISTRICTS,
  guessDistrict,
  MANUAL_ACCOUNT_KINDS,
  MANUAL_WALLETS,
  type ManualMethod,
  type OnlineMethod,
  ONLINE_METHOD_LABELS,
  type PaymentPlan,
  type PostOfferChoice,
  suggestAreas,
  TRX_ID_PATTERN,
} from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { type FormEvent, type ReactNode, useEffect, useRef, useState, useTransition } from 'react';
import { myCheckoutDetails } from '@/lib/account/actions';
import { placeOrder } from '@/lib/checkout-actions';
import { quoteCheckout } from '@/lib/checkout-quote';
import { productUrl } from '@/lib/format';
import { trackEvent } from '@/lib/tracking';
import { useStoreSettings } from '../providers/store-settings';
import { limitMessage, showStoreToast } from '../store-toast';
import { BumpOptions, useBumpPick } from './bump-picker';
import { AdvanceNote, OtpBox } from './checkout-guards';
import { CouponBox } from './coupon-box';
import { checkoutSessionKey, resetCheckoutSession, saveDraft } from './incomplete';
import { ORDER_RULES, confirmationUrl, normalizePhone } from './order-form';
import { gatewayReturnUrl, goToGateway, usePaymentOptions } from './payment';
import { availableGateways, PayBrand, PlanPicker, WalletLogo } from './payment-choice';

/** "৳1,150" */
const tk = (n: number) => `৳${Math.round(n).toLocaleString('en-US')}`;
const BN = '০১২৩৪৫৬৭৮৯';
/** Bangla digits typed into the phone box become English ones. */
const enDigits = (v: string) => v.replace(/[০-৯]/g, (d) => String(BN.indexOf(d)));
const norm = (v: string) =>
  v
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^a-zঀ-৿]/g, '');
/** Dhaka first, then by Bangla name (the landing design's district list). */
const DISTRICT_LIST = [...DISTRICTS].sort((a, b) =>
  a.key === 'dhaka' ? -1 : b.key === 'dhaka' ? 1 : a.bn.localeCompare(b.bn, 'bn'),
);
const WALLET_METHODS = ['bkash_manual', 'nagad_manual'] as const;
const WALLET_CLS: Record<ManualMethod, string> = { bkash_manual: 'bk', nagad_manual: 'ng' };

/** The shopper's details are remembered for the next order (Buy now and the checkout page). */
const QC_KEY = 'ehans-qc-customer';
const CHECKOUT_KEY = 'ehans-mart-customer';

interface Details {
  name: string;
  phone: string;
  address: string;
  district: string;
}
const EMPTY: Details = { name: '', phone: '', address: '', district: '' };

/** A product's name as a link to its page, in a new tab so the checkout stays open. */
function ProductLink({ slug, children }: { slug?: string; children: ReactNode }) {
  if (!slug) return <>{children}</>;
  return (
    <a className="qx-pl" href={productUrl(slug)} target="_blank" rel="noopener">
      {children}
    </a>
  );
}

function remembered(): Details {
  for (const key of [QC_KEY, CHECKOUT_KEY]) {
    try {
      const s = JSON.parse(window.localStorage.getItem(key) ?? 'null') as Partial<Details> | null;
      if (s && typeof s.phone === 'string' && s.phone) {
        return {
          name: typeof s.name === 'string' ? s.name : '',
          phone: s.phone,
          address: typeof s.address === 'string' ? s.address : '',
          district: typeof s.district === 'string' ? s.district : '',
        };
      }
    } catch {
      // storage blocked or broken: try the next
    }
  }
  return EMPTY;
}

/* ---------- icons (the landing design's) ---------- */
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
const USER_D = (
  <>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21a8 8 0 0 1 16 0" />
  </>
);
const HOME_D = (
  <>
    <path d="M3 10.5 12 3l9 7.5" />
    <path d="M5 9v12h14V9" />
    <path d="M10 21v-6h4v6" />
  </>
);
const PIN_D = (
  <>
    <path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z" />
    <circle cx="12" cy="9" r="2.5" />
  </>
);
const CHECK_D = <path d="M20 6 9 17l-5-5" />;
const NOTE_D = (
  <>
    <path d="M4 4h16v12H8l-4 4z" />
    <path d="M8 9h8M8 12h5" />
  </>
);
const X_D = <path d="M18 6 6 18M6 6l12 12" />;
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

/**
 * The quick checkout popup in the landing page's checkout design (`.qx` in
 * ehans-additions.css): your details with address suggestions and the district list,
 * payment (cash on delivery, Send Money, online gateways), your order with the recommended
 * product (the API's order bump) and the confirm button. Used by "Buy it now" (one product)
 * and the cart drawer's Checkout (the whole cart) when Store settings → Quick checkout is on.
 * Prices, the bump and delivery always come from the API's quote; the API places the order.
 */
export function QuickCheckout({
  open,
  onClose,
  mode,
  items,
  landingPageId = null,
  fallbackImage = null,
  onPlaced,
  inline = false,
  onRemoveLine,
  blocked = null,
  initialError = null,
  lineLabels = {},
  onQuantity,
  addMore,
}: {
  open: boolean;
  onClose: () => void;
  mode: 'buy_now' | 'cart';
  items: CheckoutItemInput[];
  landingPageId?: string | null;
  fallbackImage?: string | null;
  /** after an order (cart mode: empty the cart) */
  onPlaced?: () => void;
  /** the /checkout page: shown in the page, not as a popup (also asks for stock and a note) */
  inline?: boolean;
  /** the checkout page's × on a line (takes it out of the cart) */
  onRemoveLine?: (productId: string, variantId: string | null) => void;
  /** why the order can't be placed yet (e.g. a cart line that needs fixing) */
  blocked?: string | null;
  /** shown until something else happens (e.g. back from a gateway without paying) */
  initialError?: string | null;
  /** the chosen bundle per `productId:variantId` ("Buy 3"), shown under the line's name */
  lineLabels?: Record<string, string>;
  /** Buy now: − / + on each line (the new piece count) */
  onQuantity?: (productId: string, variantId: string | null, quantity: number) => void;
  /** Buy now: shown under the lines ("add another colour / size") */
  addMore?: ReactNode;
}) {
  const router = useRouter();
  const store = useStoreSettings();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [shown, setShown] = useState(false);
  const [values, setValues] = useState<Details>(EMPTY);
  // the district box's own text while typing (null = the chosen district's Bangla name)
  const [distInput, setDistInput] = useState<string | null>(null);
  const [distOpen, setDistOpen] = useState(false);
  const [distAt, setDistAt] = useState(0);
  const distByHand = useRef(false);
  const [addrOpen, setAddrOpen] = useState(false);
  const [addrAt, setAddrAt] = useState(0);
  const [bad, setBad] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(initialError);
  // "max per order" errors show as a pop-up at the top of the screen, not in the order box
  const toastShown = useRef('');
  const [note, setNote] = useState('');
  const [noteOpen, setNoteOpen] = useState(false);
  const active = open || inline;
  const [quote, setQuote] = useState<CheckoutQuote | null>(null);
  const [couponCode, setCouponCode] = useState<string | null>(null);
  const [quotedCode, setQuotedCode] = useState<string | null>(null);
  const [bumpOn, setBumpOn] = useState(false);
  // the order bump's variant / pack (sent only once it is added)
  const bumpPicker = useBumpPick(quote?.bump ?? null);
  const bumpChoice = bumpOn ? (bumpPicker.pick?.choice ?? null) : null;
  const bumpChoiceKey = bumpChoice ? JSON.stringify(bumpChoice) : '';
  const payments = usePaymentOptions();
  const [pay, setPay] = useState<CheckoutPaymentMethod>('cod');
  const [plan, setPlan] = useState<PaymentPlan>(50);
  const [trx, setTrx] = useState('');
  const [copied, setCopied] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [placing, startPlacing] = useTransition();
  const tracked = useRef(false);
  const placedRef = useRef(false);

  const itemsKey = JSON.stringify(items);
  const phone = normalizePhone(values.phone);
  const quotePhone = ORDER_RULES.phone(values.phone) ? phone : null;

  // the last order's details, else the signed-in profile's
  const prefill = () => {
    setValues((v) => (v === EMPTY ? remembered() : v));
    // signed in: fill whatever is still empty from the saved profile
    void myCheckoutDetails().then((d) => {
      if (!d) return;
      setValues((v) => ({
        name: v.name || d.name,
        phone: v.phone || d.phone,
        address: v.address || d.address,
        district: v.district || d.district,
      }));
    });
  };
  const prefillRef = useRef(prefill);
  useEffect(() => {
    // the checkout page: filled once, after the first render (localStorage is browser-only)
    if (inline) prefillRef.current();
  }, [inline]);

  // open/close the native modal dialog
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      prefillRef.current();
      setError(null);
      tracked.current = false;
      dialog.showModal();
      document.documentElement.classList.add('quick-checkout-open');
      requestAnimationFrame(() => setShown(true));
    } else if (!open && dialog.open) {
      setShown(false);
      dialog.close();
    }
    if (!open) document.documentElement.classList.remove('quick-checkout-open');
  }, [open]);

  // the checkout page and Buy now with − / + ask for stock and the per-order limit
  const stockReport = inline || Boolean(onQuantity);
  // exact prices from the API (bundles, coupon, the recommended product, delivery by district)
  useEffect(() => {
    if (!active) return;
    const list = JSON.parse(itemsKey) as CheckoutItemInput[];
    if (!list.length) return;
    let cancelled = false;
    const t = window.setTimeout(async () => {
      const r = await quoteCheckout(
        list,
        values.district || null,
        couponCode,
        quotePhone,
        landingPageId,
        stockReport,
        {
          addBump: bumpOn,
          choice: bumpChoiceKey ? (JSON.parse(bumpChoiceKey) as PostOfferChoice) : null,
        },
      );
      if (cancelled) return;
      setQuotedCode(couponCode);
      if ('quote' in r) {
        if (!tracked.current) {
          tracked.current = true;
          trackEvent('InitiateCheckout', {
            value: r.quote.total,
            contentIds: r.quote.lines.map((l) => l.productId),
            numItems: r.quote.lines.reduce((n, l) => n + l.quantity, 0),
          });
        }
        setQuote(r.quote);
        setError(null);
        // the offer went away (sold out, order changed): it is no longer in the order
        if (!r.quote.bump) setBumpOn(false);
      } else {
        setQuote(null);
        setError(r.error);
      }
    }, 150);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [
    active,
    stockReport,
    itemsKey,
    values.district,
    couponCode,
    quotePhone,
    landingPageId,
    bumpOn,
    bumpChoiceKey,
  ]);

  // the order panel's "Incomplete orders" once a valid phone is typed
  useEffect(() => {
    if (active && !placedRef.current) {
      saveDraft({ ...values, items: JSON.parse(itemsKey) as CheckoutItemInput[] });
    }
  }, [active, values, itemsKey]);

  /* ---------- payment ---------- */
  const wallets = WALLET_METHODS.filter((m) => payments.manual[MANUAL_WALLETS[m].key]);
  const gateways = availableGateways(payments);
  // Fraud & security: a risky number pays first (no cash on delivery)
  const adv = quote?.advanceRequired ?? null;
  const method: CheckoutPaymentMethod =
    wallets.find((m) => m === pay) ??
    gateways.find((g) => g.key === pay)?.key ??
    (adv ? (wallets[0] ?? gateways[0]?.key ?? 'cod') : 'cod');
  const wallet = (WALLET_METHODS as readonly string[]).includes(method)
    ? (method as ManualMethod)
    : null;
  const gateway = gateways.some((g) => g.key === method) ? (method as OnlineMethod) : null;
  const account = wallet ? payments.manual[MANUAL_WALLETS[wallet].key] : null;
  const gatewayLabel = gateway ? ONLINE_METHOD_LABELS[gateway].replace(/ \(.*\)$/, '') : '';

  /* ---------- totals ---------- */
  const bump = quote?.bump ?? null;
  // the bump's product is never one of the cart's own (the API skips those)
  const isBumpLine = (l: CheckoutQuote['lines'][number]) =>
    bumpOn && bump !== null && l.productId === bump.productId;
  const bumpLine = quote?.lines.find(isBumpLine) ?? null;
  const lines = quote?.lines.filter((l) => !isBumpLine(l)) ?? [];
  // bundle name under a line; a product without options has no variant in the cart or the
  // Buy now popup, while the quote names its single "Default Title" variant
  const labelOf = (l: CheckoutQuote['lines'][number]) =>
    lineLabels[`${l.productId}:${l.variantId ?? ''}`] ?? lineLabels[`${l.productId}:`];
  // the checkout page asks the quote for stock: more than in stock (shown on the line) or above
  // the product's limit (shown as a pop-up)
  const problemOf = (l: CheckoutQuote['lines'][number]) =>
    l.stock !== undefined && l.quantity > l.stock
      ? l.stock <= 0
        ? 'স্টকে নেই — এটা সরিয়ে দিন'
        : `স্টকে আছে মাত্র ${l.stock}টি — কম নিন`
      : null;
  const overLimit = lines.filter(
    (l) => !problemOf(l) && l.limit !== undefined && l.quantity > l.limit,
  );
  const limitText = overLimit.length
    ? overLimit.map((l) => limitMessage(l.name, l.limit!)).join('\n')
    : null;
  const problem =
    blocked ?? (lines.some((l) => problemOf(l)) ? 'কিছু পণ্যের পরিমাণ ঠিক করুন (নিচে দেখুন)' : null);
  // pop up once each time a new over-the-limit quantity is quoted
  useEffect(() => {
    if (limitText && limitText !== toastShown.current) showStoreToast(limitText);
    toastShown.current = limitText ?? '';
  }, [limitText]);
  const district = values.district;
  const zone = district ? (quote?.zone ?? null) : null;
  const shipping = zone && quote ? (quote.freeShipping ? 0 : quote.shipping) : null;
  const total = quote?.total ?? 0;
  const payNow = gateway && quote ? (adv ? Math.min(adv, total) : advanceFor(total, plan)) : 0;

  /* ---------- district picker (Bangla or English typing) ---------- */
  const picked = DISTRICTS.find((d) => d.key === district);
  const distText = distInput ?? picked?.bn ?? '';
  const q = norm(distText);
  const distShown =
    q && picked?.bn !== distText
      ? DISTRICT_LIST.filter((d) => norm(d.bn).includes(q) || norm(d.name).includes(q))
      : DISTRICT_LIST;
  const chooseDistrict = (key: string, byHand = true) => {
    const d = DISTRICTS.find((x) => x.key === key);
    if (!d) return;
    if (byHand) distByHand.current = true;
    setValues((s) => ({ ...s, district: d.key }));
    setDistInput(null);
    setDistOpen(false);
    if (bad === 'district') setBad(null);
    setError(null);
  };

  /* ---------- address suggestions ("Mirpur, Dhaka") ---------- */
  const areas = addrOpen ? suggestAreas(values.address) : [];
  const typedPart = values.address.split(',').at(-1)?.trim().toLowerCase() ?? '';
  const showAreas =
    areas.length > 0 && !areas.some((x) => x.label.toLowerCase().endsWith(typedPart));
  const pickArea = (a: AreaSuggestion) => {
    set('address', applyAreaSuggestion(values.address, a));
    chooseDistrict(a.district.key);
    setAddrOpen(false);
  };

  const set = (k: keyof Details, v: string) => {
    setValues((s) => ({ ...s, [k]: k === 'phone' ? enDigits(v).replace(/[^0-9+]/g, '') : v }));
    if (bad === k) setBad(null);
    setError(null);
  };
  // typing the address picks the district (until one is picked by hand)
  const onAddress = (address: string) => {
    set('address', address);
    if (distByHand.current) return;
    const g = guessDistrict(address);
    if (g && g.district.key !== district) chooseDistrict(g.district.key, false);
  };

  const copy = async (what: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      return;
    }
    setCopied(what);
    window.setTimeout(() => setCopied(null), 1500);
  };

  const fail = (field: string, msg: string) => {
    setBad(field);
    setError(msg);
    document.getElementById(`qx-${field}`)?.focus();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ORDER_RULES.name(values.name)) return fail('name', 'অনুগ্রহ করে আপনার নাম লিখুন');
    if (!ORDER_RULES.phone(values.phone)) return fail('phone', 'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন');
    if (!ORDER_RULES.address(values.address)) return fail('address', 'অনুগ্রহ করে সম্পূর্ণ ঠিকানা লিখুন');
    if (!district) return fail('district', 'লিস্ট থেকে আপনার জেলা বেছে নিন');
    if (quote?.otpRequired && otpCode.length !== 6) {
      setError('আপনার মোবাইলে পাঠানো ৬ ডিজিটের কোডটি লিখুন (Send code চাপুন)');
      document.getElementById('qc-otp')?.focus();
      return;
    }
    if (wallet && !TRX_ID_PATTERN.test(trx)) {
      return fail('trx', 'পেমেন্টের পর পাওয়া ট্রানজেকশন আইডি (TrxID) লিখুন');
    }
    if (problem) {
      setError(problem);
      return;
    }
    if (limitText) {
      showStoreToast(limitText);
      return;
    }
    setError(null);
    startPlacing(async () => {
      const r = await placeOrder({
        mode,
        items: JSON.parse(itemsKey) as CheckoutItemInput[],
        customerName: values.name.trim(),
        phone,
        address: values.address.trim(),
        district,
        // only a code the quote accepted; the API checks it again
        couponCode: quote?.coupon?.code ?? null,
        landingPageId,
        sessionKey: checkoutSessionKey() || null,
        paymentMethod: method,
        trxId: wallet ? trx : null,
        paymentPlan: gateway && !adv ? plan : undefined,
        paymentReturnUrl: gateway ? gatewayReturnUrl(gateway) : null,
        advanceOnly: Boolean(adv && gateway),
        otpCode: quote?.otpRequired ? otpCode : null,
        addBump: bumpOn && Boolean(bump),
        bumpChoice: bumpOn && bump ? bumpChoice : null,
        note: inline ? note.trim() || null : null,
      });
      if ('errors' in r) {
        setError(r.errors[0] ?? 'অর্ডার করা যায়নি। আবার চেষ্টা করুন বা আমাদের কল করুন।');
        return;
      }
      const saved = JSON.stringify({
        name: values.name.trim(),
        phone,
        address: values.address.trim(),
        district,
      });
      for (const key of [QC_KEY, CHECKOUT_KEY]) {
        try {
          window.localStorage.setItem(key, saved);
        } catch {
          // storage unavailable
        }
      }
      placedRef.current = true;
      resetCheckoutSession();
      if (r.order.redirectUrl) {
        // pay on the gateway's page (the cart is emptied once it is paid)
        goToGateway(r.order.redirectUrl, r.order.number, mode === 'cart');
        return;
      }
      router.push(confirmationUrl(r.order));
      onPlaced?.();
      onClose();
    });
  };

  const submitLabel = placing
    ? gateway
      ? `${gatewayLabel} খোলা হচ্ছে…`
      : 'অর্ডার হচ্ছে…'
    : gateway
      ? `${gatewayLabel} দিয়ে ${quote ? tk(payNow) : ''} পে করুন`
      : `অর্ডার কনফার্ম করুন${quote ? ` · ${tk(total)}` : ''}`;

  const body = (
    <div className={inline ? 'qx qx-page' : 'qx'}>
      <div className="card">
        <p className="lbl">আপনার তথ্য দিন</p>
        <div className="fields">
          <span className="inp">
            <Icon w={1.9} d={USER_D} />
            <input
              id="qx-name"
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
              id="qx-phone"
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
          {quote?.otpRequired ? (
            <OtpBox phone={quotePhone} code={otpCode} onCode={setOtpCode} look="qc" />
          ) : null}
          <div className={showAreas ? 'cb open' : 'cb'}>
            <span className="inp">
              <Icon w={1.9} d={HOME_D} />
              <input
                id="qx-address"
                className={bad === 'address' ? 'bad' : undefined}
                autoComplete="shipping street-address"
                aria-label="সম্পূর্ণ ঠিকানা"
                placeholder="সম্পূর্ণ ঠিকানা (বাসা, রোড, এলাকা, থানা)"
                maxLength={300}
                value={values.address}
                role="combobox"
                aria-expanded={showAreas}
                aria-controls="qx-addr-list"
                aria-autocomplete="list"
                onChange={(e) => {
                  onAddress(e.target.value);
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
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    setAddrOpen(false);
                  }
                }}
              />
            </span>
            {showAreas ? (
              <ul className="cb-list" id="qx-addr-list" role="listbox">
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
              <Icon w={1.9} d={PIN_D} />
              <input
                id="qx-district"
                className={
                  [bad === 'district' ? 'bad' : '', !district || zone ? 'chip-on' : '']
                    .filter(Boolean)
                    .join(' ') || undefined
                }
                role="combobox"
                aria-label="জেলা"
                aria-expanded={distOpen}
                aria-controls="qx-dist-list"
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
                  setDistInput(e.target.value);
                  setValues((s) => ({ ...s, district: '' }));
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
                  } else if (e.key === 'Escape' && distOpen) {
                    // close the list, not the popup
                    e.preventDefault();
                    setDistOpen(false);
                  }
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
              <ul className="cb-list" id="qx-dist-list" role="listbox">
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
                ঢাকার ভিতরে <b className="num">{tk(store.deliveryInsideDhaka)}</b> · ঢাকার বাইরে{' '}
                <b className="num">{tk(store.deliveryOutsideDhaka)}</b> — জেলা দিলে চার্জ অটো বসবে
              </span>
            </p>
          ) : null}
          {inline ? (
            noteOpen ? (
              <span className="inp has-x">
                <Icon w={1.9} d={NOTE_D} />
                <input
                  id="qx-note"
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
                  window.setTimeout(() => document.getElementById('qx-note')?.focus(), 0);
                }}
              >
                + নোট যোগ করুন
              </button>
            )
          ) : null}
        </div>

        <div className="sep"></div>
        <p className="lbl">পেমেন্ট মেথড</p>
        <div className="pays">
          {!adv ? (
            <label className={method === 'cod' ? 'pay full on' : 'pay full'}>
              <input
                type="radio"
                name="qx-pay"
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
                name="qx-pay"
                value={m}
                checked={method === m}
                onChange={() => setPay(m)}
              />
              <span className="dot"></span>
              <PayBrand brand={MANUAL_WALLETS[m].key} name={MANUAL_WALLETS[m].label} />
            </label>
          ))}
          {gateways.map((g) => (
            <label key={g.key} className={method === g.key ? 'pay on' : 'pay'}>
              <input
                type="radio"
                name="qx-pay"
                value={g.key}
                checked={method === g.key}
                onChange={() => setPay(g.key)}
              />
              <span className="dot"></span>
              <PayBrand brand={g.key} name={g.short} />
            </label>
          ))}
        </div>
        {adv && quote ? <AdvanceNote amount={adv} total={quote.total} look="qc" /> : null}
        {gateway && !adv ? (
          <PlanPicker plan={plan} onChange={setPlan} total={quote?.total ?? null} look="qc" />
        ) : null}
        {wallet && account ? (
          <div className={WALLET_CLS[wallet] === 'ng' ? 'wal ng' : 'wal'}>
            <div className="wal-h">
              <span className={`pm-logo ${WALLET_CLS[wallet]}`}>
                <WalletLogo wallet={MANUAL_WALLETS[wallet].key} alt={MANUAL_WALLETS[wallet].bn} />
              </span>
              <span>
                <b>{MANUAL_WALLETS[wallet].bn}ে পেমেন্ট করুন</b>
                <small>
                  {MANUAL_ACCOUNT_KINDS[account.kind].action} করুন, তারপর ট্রানজেকশন আইডি দিন
                </small>
              </span>
            </div>
            <div className="wal-r">
              <span>পরিমাণ</span>
              <b className={zone ? 'num' : 'num pend'}>{zone ? tk(total) : 'আগে জেলা বেছে নিন'}</b>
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
                {MANUAL_WALLETS[wallet].bn} নম্বর ({MANUAL_ACCOUNT_KINDS[account.kind].bn})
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
                id="qx-trx"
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
        {quote ? (
          <>
            <div className="items">
              {lines.map((l) => (
                <div key={`${l.productId}:${l.variantId ?? ''}`} className="it">
                  <span className="th">
                    {(l.image ?? fallbackImage) ? (
                      <img src={l.image ?? fallbackImage ?? ''} alt="" />
                    ) : null}
                    <span className="q">{l.quantity}</span>
                  </span>
                  <span className="nm">
                    <ProductLink slug={l.slug}>{l.name}</ProductLink>
                    {l.variantTitle || labelOf(l) ? (
                      <small>{[l.variantTitle, labelOf(l)].filter(Boolean).join(' · ')}</small>
                    ) : null}
                    {problemOf(l) ? <small className="stock-bad">{problemOf(l)}</small> : null}
                    {onQuantity ? (
                      <span className="stp">
                        <button
                          type="button"
                          aria-label="একটি কমান"
                          disabled={l.quantity <= 1}
                          onClick={() =>
                            onQuantity(l.productId, l.variantId ?? null, l.quantity - 1)
                          }
                        >
                          −
                        </button>
                        <b className="num">{l.quantity}</b>
                        <button
                          type="button"
                          aria-label="একটি বাড়ান"
                          disabled={
                            (l.limit !== undefined && l.quantity >= l.limit) ||
                            (l.stock !== undefined && l.quantity >= l.stock)
                          }
                          onClick={() =>
                            onQuantity(l.productId, l.variantId ?? null, l.quantity + 1)
                          }
                        >
                          +
                        </button>
                      </span>
                    ) : null}
                  </span>
                  <span className="pr num">{tk(l.lineSubtotal - l.lineDiscount)}</span>
                  {onRemoveLine ? (
                    <button
                      type="button"
                      className="rm"
                      aria-label={`${l.name} সরান`}
                      onClick={() => onRemoveLine(l.productId, l.variantId ?? null)}
                    >
                      <Icon w={2.6} d={X_D} />
                    </button>
                  ) : null}
                </div>
              ))}
              {addMore}
              {bumpOn && bump ? (
                <div className="it">
                  <span className="th">
                    {(bumpPicker.pick?.image ?? bump.image) ? (
                      <img src={bumpPicker.pick?.image ?? bump.image ?? ''} alt="" />
                    ) : null}
                    <span className="q">
                      {bumpLine?.quantity ?? bumpPicker.pick?.quantity ?? 1}
                    </span>
                  </span>
                  <span className="nm">
                    <ProductLink slug={bump.slug}>{bump.name}</ProductLink>
                    <small>
                      {['স্পেশাল অফার', bumpLine ? bumpLine.variantTitle : bump.variantTitle]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                  </span>
                  <span className="pr num">
                    {tk(
                      bumpLine
                        ? bumpLine.lineSubtotal - bumpLine.lineDiscount
                        : (bumpPicker.pick?.price ?? bump.price),
                    )}
                  </span>
                  <button
                    type="button"
                    className="rm"
                    aria-label="অফারটা সরান"
                    onClick={() => setBumpOn(false)}
                  >
                    <Icon w={2.6} d={X_D} />
                  </button>
                </div>
              ) : null}
            </div>
            <CouponBox
              look="qc"
              code={couponCode}
              applied={quote.coupon ?? null}
              error={quote.couponError ?? null}
              checking={couponCode !== null && quotedCode !== couponCode}
              onApply={setCouponCode}
              onRemove={() => setCouponCode(null)}
            />
            <div className="rows">
              <div className="row">
                <span>Subtotal</span>
                <span className="num">{tk(quote.subtotal - quote.bundleDiscount)}</span>
              </div>
              {quote.coupon?.discount ? (
                <div className="row disc">
                  <span>Coupon ({quote.coupon.code})</span>
                  <span className="num">−{tk(quote.coupon.discount)}</span>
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
          </>
        ) : error ? null : (
          <div className="loading" aria-label="Loading your order">
            <span></span>
            <span></span>
          </div>
        )}
        {bump ? (
          <div className={bumpOn ? 'bump on' : 'bump'}>
            <svg className="ants" aria-hidden="true">
              <rect x="1" y="1" rx="13" ry="13" />
            </svg>
            <div className="bump-body">
              {(bumpPicker.pick?.image ?? bump.image) ? (
                <div className="bump-img">
                  <img src={bumpPicker.pick?.image ?? bump.image ?? ''} alt={bump.name} />
                </div>
              ) : null}
              <div>
                <b>
                  <ProductLink slug={bump.slug}>{bump.name}</ProductLink>
                  {bumpPicker.pick?.title ? ` (${bumpPicker.pick.title})` : ''}
                </b>
                <div className="bp num">
                  {(bumpPicker.pick?.compareAt ?? bump.compareAt) >
                  (bumpPicker.pick?.price ?? bump.price) ? (
                    <s>{tk(bumpPicker.pick?.compareAt ?? bump.compareAt)}</s>
                  ) : null}
                  <strong>{tk(bumpPicker.pick?.price ?? bump.price)}</strong>
                </div>
                <small>{bumpNote(store.bumpNote, bump.note)}</small>
              </div>
            </div>
            <BumpOptions bump={bump} picker={bumpPicker} />
            <div className="bump-act">
              {bumpOn ? (
                <div className="bump-done fade">
                  <span>
                    <Icon w={3} d={CHECK_D} />
                    অ্যাড হয়ে গেছে
                  </span>
                  <button
                    type="button"
                    className="bump-rm"
                    aria-label="নিব না, রিমুভ করুন"
                    onClick={() => setBumpOn(false)}
                  >
                    <Icon w={2.4} d={X_D} />
                    রিমুভ
                  </button>
                </div>
              ) : (
                <button type="button" className="bump-yes" onClick={() => setBumpOn(true)}>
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
        <button
          type="submit"
          className="btn btn-red submit satin"
          disabled={placing || !quote}
          aria-busy={placing}
        >
          {BOLT}
          {submitLabel}
        </button>
        <p className="note">
          {gateway
            ? adv
              ? `অগ্রিম ${gatewayLabel}-এর পেজে, বাকিটা ডেলিভারির সময়`
              : plan === 100
                ? `পুরো টাকা ${gatewayLabel}-এর নিরাপদ পেজে`
                : `${plan}% এখন ${gatewayLabel}-এর পেজে, বাকিটা ডেলিভারির সময়`
            : 'অর্ডারের পর আমাদের প্রতিনিধি কল করে কনফার্ম করবেন'}
        </p>
      </div>
    </div>
  );

  if (inline) {
    return (
      <form className="qx-checkout" noValidate onSubmit={submit}>
        <div className="qx-wrap">
          <div className="qx-title">
            <h1>অর্ডার করতে ফর্মটি পূরণ করুন</h1>
            <p>ক্যাশ অন ডেলিভারি — পণ্য হাতে পেয়ে টাকা দিন</p>
          </div>
          {body}
        </div>
      </form>
    );
  }

  return (
    <dialog
      ref={dialogRef}
      className={`quick-checkout qx-modal${shown ? ' is-open' : ''}`}
      aria-labelledby="qx-title"
      onClose={onClose}
      onClick={(e) => {
        // a click on the backdrop (the dialog element itself) closes it
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form className="qc-form" noValidate onSubmit={submit}>
        <header className="qc-head">
          <p className="qc-title" id="qx-title">
            অর্ডার করতে ফর্মটি পূরণ করুন
          </p>
          <button type="button" className="qc-close" aria-label="Close" onClick={onClose}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none">
              <path
                d="M3 15L15 3M15 15L3 3"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </header>

        <div className="qc-body">{body}</div>
      </form>
    </dialog>
  );
}
