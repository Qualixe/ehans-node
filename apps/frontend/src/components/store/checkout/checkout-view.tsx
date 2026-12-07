'use client';

import {
  type AreaSuggestion,
  applyAreaSuggestion,
  type CheckoutItemInput,
  type CheckoutPaymentMethod,
  type CheckoutQuote,
  cleanTrxId,
  deliveryFee,
  DISTRICTS,
  guessDistrict,
  MANUAL_ACCOUNT_KINDS,
  MANUAL_WALLETS,
  type ManualMethod,
  MAX_QUANTITY_PER_ITEM,
  ONLINE_METHOD_LABELS,
  type ProductDetail,
  suggestAreas,
  TRX_ID_PATTERN,
} from '@ehans/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  type FormEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from 'react';
import { myCheckoutDetails } from '@/lib/account/actions';
import { placeOrder } from '@/lib/checkout-actions';
import { quoteCheckout } from '@/lib/checkout-quote';
import { trackEvent } from '@/lib/tracking';
import { getPublicEnv } from '@/lib/env';
import { useIsClient } from '../hooks';
import { packLabel, piecesOf, useCart } from '../providers/cart-store';
import { useStoreSettings } from '../providers/store-settings';
import { AdvanceNote, OtpBox } from './checkout-guards';
import { checkoutSessionKey, resetCheckoutSession, saveDraft } from './incomplete';
import {
  ORDER_FIELDS,
  ORDER_RULES,
  type OrderField,
  confirmationUrl,
  normalizePhone,
} from './order-form';
import { gatewayReturnUrl, goToGateway, usePaymentOptions } from './payment';
import { availableGateways } from './payment-choice';

type Values = Record<OrderField | 'note', string>;

/** Dhaka first, then by Bangla name (the landing page's district list). */
const SORTED = [...DISTRICTS].sort((a, b) =>
  a.key === 'dhaka' ? -1 : b.key === 'dhaka' ? 1 : a.bn.localeCompare(b.bn, 'bn'),
);
/** Bangla or English typing, spaces and marks ignored */
const normName = (v: string) =>
  v
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^a-zঀ-৿]/g, '');
const NOTE_MAX = 200;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The last order's delivery details, filled in next time (this browser only). */
const SAVED_KEY = 'ehans-mart-customer';
const noSubscribe = () => () => undefined;

const ERRORS: Record<OrderField, string> = {
  name: 'Please enter your name',
  phone: 'Enter a valid 11-digit mobile number',
  district: 'Select your district',
  address: 'Please enter your full address',
};

/** The demo's money format: ৳1,520 */
const tk = (n: number) => `৳${Math.round(n).toLocaleString('en-US')}`;

const PAY_LOOK: Record<ManualMethod, { color: string; logo: string }> = {
  bkash_manual: { color: '#e2136e', logo: '/assets/images/payment-bkash.png' },
  nagad_manual: { color: '#ec1c24', logo: '/assets/images/payment-nagad.png' },
};

const Icon = ({ d, w = 1.8 }: { d: ReactNode; w?: number }) => (
  <svg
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
const ICONS: Record<OrderField, ReactNode> = {
  name: (
    <Icon
      d={
        <>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
        </>
      }
    />
  ),
  phone: (
    <Icon
      w={2}
      d={
        <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" />
      }
    />
  ),
  address: (
    <Icon
      d={
        <>
          <path d="m3 11 9-8 9 8v10H3z" />
          <path d="M9 21v-7h6v7" />
        </>
      }
    />
  ),
  district: (
    <Icon
      w={2}
      d={
        <>
          <path d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z" />
          <circle cx="12" cy="10" r="2.5" />
        </>
      }
    />
  ),
};
const X_ICON = <Icon w={2.2} d={<path d="M18 6 6 18M6 6l12 12" />} />;
const CHECK = <Icon w={3} d={<path d="M20 6 9 17l-5-5" />} />;
const COPY = (
  <Icon
    w={2}
    d={
      <>
        <rect x="9" y="9" width="12" height="12" rx="2" />
        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
      </>
    }
  />
);

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  const copy = () => {
    const ok = () => {
      setDone(true);
      window.setTimeout(() => setDone(false), 1600);
    };
    void navigator.clipboard?.writeText(text).then(ok, ok);
  };
  return (
    <button type="button" className={`pb-copy${done ? ' copied' : ''}`} onClick={copy}>
      {COPY}
      {done ? 'কপি হয়েছে' : 'কপি'}
    </button>
  );
}

/**
 * Cart checkout, as the client's demo: "Delivery information" (name, mobile, address, district
 * filled from the address, an optional note behind a link), "Payment method" (cash on delivery,
 * or bKash / Nagad Send Money with the TrxID), and "Your order" with the order bump and the
 * confirm button. Prices, the bump and delivery are always the API's quote.
 * Styles: `.dco` in styles/store/ehans-additions.css.
 */
export function CheckoutView() {
  const { items, clear, remove, repair } = useCart();
  const store = useStoreSettings();
  const ready = useIsClient();
  const router = useRouter();
  const [values, setValues] = useState<Values>({
    name: '',
    phone: '',
    address: '',
    district: '',
    note: '',
  });
  const [invalid, setInvalid] = useState<Set<OrderField>>(new Set());
  const [errors, setErrors] = useState<string[]>([]);
  const [quote, setQuote] = useState<CheckoutQuote | null>(null);
  const [autoFlash, setAutoFlash] = useState(0);
  const [prefilled, setPrefilled] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [bumpOn, setBumpOn] = useState(false);
  const [placing, startPlacing] = useTransition();
  const [placed, setPlaced] = useState(false);
  const checkoutTracked = useRef(false);
  const payments = usePaymentOptions();
  const [pay, setPay] = useState<CheckoutPaymentMethod>('cod');
  const [trx, setTrx] = useState('');
  const [trxBad, setTrxBad] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpMissing, setOtpMissing] = useState(false);

  // back from an online gateway without paying (risky-number advance): say why
  const paymentError = useSyncExternalStore(
    noSubscribe,
    () => new URLSearchParams(window.location.search).get('payment_error')?.slice(0, 300) ?? null,
    () => null,
  );
  const shownErrors = errors.length ? errors : paymentError ? [paymentError] : [];

  const wallets = (['bkash_manual', 'nagad_manual'] as const).filter(
    (m) => payments.manual[MANUAL_WALLETS[m].key],
  );
  // Fraud & security: a risky number pays first (no cash on delivery)
  const adv = quote?.advanceRequired ?? null;
  const manual = wallets.find((m) => m === pay) ?? (adv ? wallets[0] : undefined) ?? null;
  // no Send Money wallet but a gateway: the advance is paid online
  const gateway = adv && !wallets.length ? (availableGateways(payments)[0]?.key ?? null) : null;
  const method: CheckoutPaymentMethod = manual ?? gateway ?? 'cod';

  // carts from older versions of the shop may hold lines without usable ids
  const usable = (i: (typeof items)[number]) =>
    Boolean(i.productId && UUID.test(i.productId) && (!i.variantId || UUID.test(i.variantId)));
  const stale = items.filter((i) => !usable(i));
  const orderItems: CheckoutItemInput[] = items.filter(usable).map((i) => ({
    productId: i.productId!,
    variantId: i.variantId ?? null,
    quantity: piecesOf(i),
  }));
  const itemsKey = JSON.stringify(orderItems);

  // a line made from a cached page may carry demo ids: look its product up by the line's link
  // and put the database ids on it (same variant, else the variant named in the title)
  const staleKey = stale.map((i) => i.id).join('|');
  useEffect(() => {
    if (!staleKey) return;
    const controller = new AbortController();
    const base = getPublicEnv().NEXT_PUBLIC_API_URL.replace(/\/$/, '');
    for (const line of stale) {
      const slug = /^\/products\/([^/?#]+)/.exec(line.url)?.[1];
      if (!slug) continue;
      fetch(`${base}/catalog/products/${slug}`, { signal: controller.signal })
        .then((r) => (r.ok ? (r.json() as Promise<ProductDetail>) : null))
        .then((p) => {
          if (!p) return;
          const variant =
            p.variants.find((v) => v.id === line.variantId) ??
            p.variants.find((v) => line.title === `${p.name} (${v.title})`) ??
            (p.variants.length === 1 ? p.variants[0] : undefined);
          if (variant || (!line.variantId && !p.variants.length)) {
            repair(line.id, { productId: p.id, variantId: variant?.id });
          }
        })
        .catch(() => undefined);
    }
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per set of stale lines
  }, [staleKey]);

  // 1) the last order on this browser, else the signed-in profile
  useEffect(() => {
    let cancelled = false;
    let saved: Partial<Values> | null = null;
    try {
      saved = JSON.parse(window.localStorage.getItem(SAVED_KEY) ?? 'null') as Partial<Values>;
    } catch {
      saved = null;
    }
    const fill = (d: Partial<Values>) =>
      setValues((v) => ({
        ...v,
        name: v.name || d.name || '',
        phone: v.phone || d.phone || '',
        address: v.address || d.address || '',
        district: v.district || d.district || '',
      }));
    // filled in a microtask, like the profile (no render-time state copy)
    void Promise.resolve(saved).then((s) => {
      if (cancelled || !s?.phone) return;
      fill(s);
      setPrefilled(true);
    });
    void myCheckoutDetails().then((d) => {
      if (cancelled || !d) return;
      fill(d);
      setPrefilled(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const quotePhone = ORDER_RULES.phone(values.phone) ? normalizePhone(values.phone) : null;

  useEffect(() => {
    const list = JSON.parse(itemsKey) as CheckoutItemInput[];
    if (!list.length) return;
    let cancelled = false;
    const t = window.setTimeout(
      async () => {
        const result = await quoteCheckout(
          list,
          values.district || null,
          null,
          quotePhone,
          null,
          true,
          { addBump: bumpOn },
        );
        if (cancelled) return;
        if ('quote' in result) {
          if (!checkoutTracked.current) {
            checkoutTracked.current = true;
            trackEvent('InitiateCheckout', {
              value: result.quote.total,
              contentIds: result.quote.lines.map((l) => l.productId),
              numItems: result.quote.lines.reduce((n, l) => n + l.quantity, 0),
            });
          }
          setQuote(result.quote);
          setErrors([]);
          // the offer went away (sold out, cart changed): it is no longer in the order
          if (!result.quote.bump) setBumpOn(false);
        } else {
          setQuote(null);
          setErrors([result.error]);
        }
      },
      checkoutTracked.current ? 150 : 0,
    );
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [itemsKey, values.district, quotePhone, bumpOn]);

  // a valid phone saves the draft for the order panel's "Incomplete orders"
  useEffect(() => {
    if (placed) return;
    saveDraft({
      name: values.name,
      phone: values.phone,
      address: values.address.trim(),
      district: values.district,
      items: JSON.parse(itemsKey) as CheckoutItemInput[],
    });
  }, [values, itemsKey, placed]);

  const mark = (field: OrderField, ok: boolean) => {
    setInvalid((s) => {
      const next = new Set(s);
      if (ok) next.delete(field);
      else next.add(field);
      return next;
    });
    return ok;
  };
  const validate = (field: OrderField, value = values[field]) =>
    mark(field, ORDER_RULES[field](value));

  const set = (field: keyof Values, v: string) => {
    setValues((s) => ({ ...s, [field]: v }));
    if (field !== 'note' && invalid.has(field)) validate(field, v);
  };

  // typing the address picks the district (until the shopper chooses one by hand)
  const onAddress = (address: string) => {
    set('address', address);
    const guess = guessDistrict(address);
    if (!guess || guess.district.key === values.district) return;
    setValues((s) => ({ ...s, address, district: guess.district.key }));
    setAutoFlash((n) => n + 1);
    mark('district', true);
  };

  // address suggestions ("Mirpur, Dhaka") for the part being typed; picking one fills the district
  const [sugOpen, setSugOpen] = useState(false);
  const [sugAt, setSugAt] = useState(0);
  const suggestions = sugOpen ? suggestAreas(values.address) : [];
  const typedPart = values.address.split(',').at(-1)?.trim().toLowerCase() ?? '';
  const showSug =
    suggestions.length > 0 && !suggestions.some((x) => x.label.toLowerCase().endsWith(typedPart));
  const pickArea = (s: AreaSuggestion) => {
    const address = applyAreaSuggestion(values.address, s);
    setValues((v) => ({ ...v, address, district: s.district.key }));
    if (s.district.key !== values.district) setAutoFlash((n) => n + 1);
    mark('district', true);
    validate('address', address);
    setSugOpen(false);
  };
  const onAddressKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showSug) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = suggestions.length;
      setSugAt((i) => (i + (e.key === 'ArrowDown' ? 1 : n - 1)) % n);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      pickArea(suggestions[Math.min(sugAt, suggestions.length - 1)]!);
    } else if (e.key === 'Escape') setSugOpen(false);
  };

  // district: a search list (Bangla or English), as the landing page's checkout
  const [distEdit, setDistEdit] = useState<string | null>(null);
  const [distOpen, setDistOpen] = useState(false);
  const [distAt, setDistAt] = useState(0);
  const pickedDistrict = DISTRICTS.find((d) => d.key === values.district);
  const distText = distEdit ?? pickedDistrict?.bn ?? '';
  const distQuery = distEdit === null ? '' : normName(distEdit);
  const distShown = distQuery
    ? SORTED.filter(
        (d) => normName(d.bn).includes(distQuery) || normName(d.name).includes(distQuery),
      )
    : SORTED;
  const chooseDistrict = (key: string) => {
    setDistEdit(null);
    setDistOpen(false);
    set('district', key);
    validate('district', key);
  };
  const onDistrictKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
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
  };

  const clearSaved = () => {
    try {
      window.localStorage.removeItem(SAVED_KEY);
    } catch {
      // nothing saved
    }
    setValues((v) => ({ ...v, name: '', phone: '', address: '', district: '' }));
    setPrefilled(false);
    document.getElementById('checkout_name')?.focus();
  };

  const lineFor = (productId: string | undefined, variantId: string | undefined) =>
    quote?.lines.find(
      (l) =>
        l.productId === productId &&
        (variantId === undefined || l.variantId === variantId) &&
        l.productId !== quote.bump?.productId,
    );
  const stockOf = (i: (typeof items)[number]) => lineFor(i.productId, i.variantId)?.stock ?? null;
  // the product's limit from the quote (10, or its biggest bundle, or its own max per order)
  const limitOf = (i: (typeof items)[number]) =>
    lineFor(i.productId, i.variantId)?.limit ?? MAX_QUANTITY_PER_ITEM;
  const overLimit = items.filter((i) => usable(i) && piecesOf(i) > limitOf(i));
  const overStock = items.filter((i) => {
    const stock = stockOf(i);
    return usable(i) && stock !== null && piecesOf(i) > stock;
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const bad = ORDER_FIELDS.filter((f) => !validate(f));
    if (bad.length) {
      document.getElementById(`checkout_${bad[0]}`)?.focus();
      return;
    }
    if (stale.length || overStock.length || overLimit.length) return;
    if (quote?.otpRequired && otpCode.length !== 6) {
      setOtpMissing(true);
      document.getElementById('ck-otp')?.focus();
      return;
    }
    if (manual && !TRX_ID_PATTERN.test(trx)) {
      setTrxBad(true);
      document.getElementById('checkout_trx')?.focus();
      return;
    }
    setOtpMissing(false);
    setErrors([]);
    startPlacing(async () => {
      const result = await placeOrder({
        mode: 'cart',
        items: orderItems,
        customerName: values.name.trim(),
        phone: normalizePhone(values.phone),
        address: values.address.trim(),
        district: values.district,
        note: values.note.trim() || null,
        sessionKey: checkoutSessionKey() || null,
        paymentMethod: method,
        trxId: manual ? trx : null,
        paymentReturnUrl: gateway ? gatewayReturnUrl(gateway) : null,
        advanceOnly: Boolean(adv && gateway),
        otpCode: quote?.otpRequired ? otpCode : null,
        addBump: bumpOn && Boolean(quote?.bump),
      });
      if ('errors' in result) {
        setErrors(result.errors);
        return;
      }
      setPlaced(true);
      resetCheckoutSession();
      try {
        window.localStorage.setItem(
          SAVED_KEY,
          JSON.stringify({
            name: values.name.trim(),
            phone: normalizePhone(values.phone),
            address: values.address.trim(),
            district: values.district,
          }),
        );
      } catch {
        // storage full or blocked: nothing to remember
      }
      if (result.order.redirectUrl) {
        goToGateway(result.order.redirectUrl, result.order.number, true);
        return;
      }
      router.push(confirmationUrl(result.order));
      clear();
    });
  };

  const empty = ready && items.length === 0 && !placed;
  // until the first quote arrives, totals come from the cart and Store settings
  const estZone = DISTRICTS.find((d) => d.key === values.district)?.zone ?? null;
  const estSubtotal = items.filter(usable).reduce((n, i) => n + i.price * i.qty, 0);
  const estDelivery = estZone ? deliveryFee(estZone, store) : 0;
  const delivery = quote
    ? quote.freeShipping || (quote.zone && quote.shipping === 0)
      ? 'Free'
      : quote.zone
        ? tk(quote.shipping)
        : 'Select district'
    : estZone
      ? tk(estDelivery)
      : 'Select district';
  const subtotal = quote ? quote.subtotal : estSubtotal;
  const bundleDiscount = quote?.bundleDiscount ?? 0;
  const total = quote ? quote.total : estSubtotal + estDelivery;
  const bump = quote?.bump ?? null;
  const wallet = manual ? payments.manual[MANUAL_WALLETS[manual].key] : null;
  const field = (name: OrderField) => `field${invalid.has(name) ? ' err' : ''}`;

  if (empty) {
    return (
      <div className="dco">
        <div className="container">
          <div className="panel dco-empty">
            <strong>Your cart is empty</strong>
            <p>Add a product before checking out.</p>
            <Link className="dco-btn" href="/collections">
              Shop Now
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="dco">
      <div className="container">
        <div className="col-head">
          <h1>Checkout</h1>
          <span className="bn">ক্যাশ অন ডেলিভারি — পণ্য হাতে পেয়ে টাকা দিন</span>
        </div>
        <form className="checkout" noValidate onSubmit={onSubmit}>
          <div>
            <div className="panel">
              <h3>Delivery information</h3>
              {prefilled ? (
                <div className="af-line bn">
                  <span>আপনার আগের তথ্য বসানো আছে।</span>
                  <button type="button" onClick={clearSaved}>
                    মুছে দিন
                  </button>
                </div>
              ) : null}
              <div className={field('name')}>
                <span className="ic">{ICONS.name}</span>
                <input
                  id="checkout_name"
                  aria-label="Your full name"
                  autoComplete="name"
                  maxLength={100}
                  placeholder="Your full name"
                  value={values.name}
                  onChange={(e) => set('name', e.target.value)}
                  onBlur={() => values.name && validate('name')}
                />
                <div className="msg">{ERRORS.name}</div>
              </div>
              <div className={field('phone')}>
                <span className="ic">{ICONS.phone}</span>
                <input
                  id="checkout_phone"
                  aria-label="Mobile number"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  maxLength={14}
                  placeholder="Mobile number (01XXXXXXXXX)"
                  value={values.phone}
                  onChange={(e) => set('phone', e.target.value)}
                  onBlur={() => values.phone && validate('phone')}
                />
                <div className="msg">{ERRORS.phone}</div>
              </div>
              {quote?.otpRequired ? (
                <div className="dco-otp">
                  <OtpBox phone={quotePhone} code={otpCode} onCode={setOtpCode} look="ck" />
                  {otpMissing && otpCode.length !== 6 ? (
                    <p className="dco-err">
                      Please type the 6-digit code we texted to your phone (tap Send code).
                    </p>
                  ) : null}
                </div>
              ) : null}
              <div className={field('address')}>
                <span className="ic">{ICONS.address}</span>
                <input
                  id="checkout_address"
                  aria-label="Full address"
                  autoComplete="street-address"
                  maxLength={450}
                  placeholder="Full address (house, road, area, thana, district)"
                  value={values.address}
                  role="combobox"
                  aria-expanded={showSug}
                  aria-controls="checkout_address_sug"
                  aria-autocomplete="list"
                  onChange={(e) => {
                    onAddress(e.target.value);
                    setSugOpen(true);
                    setSugAt(0);
                  }}
                  onFocus={() => setSugOpen(true)}
                  onKeyDown={onAddressKey}
                  onBlur={() => {
                    setSugOpen(false);
                    if (values.address) validate('address');
                  }}
                />
                {showSug ? (
                  <ul className="dco-sug" id="checkout_address_sug" role="listbox">
                    {suggestions.map((x, i) => (
                      <li
                        key={x.label}
                        role="option"
                        aria-selected={i === sugAt}
                        className={i === sugAt ? 'on' : undefined}
                        // mousedown: before the input's blur closes the list
                        onMouseDown={(e) => {
                          e.preventDefault();
                          pickArea(x);
                        }}
                        onMouseEnter={() => setSugAt(i)}
                      >
                        {ICONS.district}
                        <span>
                          {x.area ? <b>{x.area}</b> : null}
                          {x.area ? `, ${x.district.name}` : <b>{x.district.name}</b>}
                        </span>
                        <small>{x.district.bn}</small>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <div className="msg">{ERRORS.address}</div>
              </div>
              <div key={autoFlash} className={`${field('district')}${autoFlash ? ' auto' : ''}`}>
                <span className="ic">{ICONS.district}</span>
                <input
                  id="checkout_district"
                  className={`dco-dist${!values.district || estZone ? ' chip-on' : ''}`}
                  role="combobox"
                  aria-label="District"
                  aria-expanded={distOpen}
                  aria-controls="checkout_district_list"
                  aria-autocomplete="list"
                  autoComplete="address-level2"
                  placeholder="জেলা"
                  value={distText}
                  onFocus={(e) => {
                    e.target.select();
                    setDistOpen(true);
                    setDistAt(0);
                  }}
                  onChange={(e) => {
                    setDistEdit(e.target.value);
                    set('district', '');
                    setDistOpen(true);
                    setDistAt(0);
                  }}
                  onKeyDown={onDistrictKey}
                  onBlur={() => {
                    setDistOpen(false);
                    // a name typed in full counts as picked
                    const n = distEdit === null ? '' : normName(distEdit);
                    const hit = n
                      ? DISTRICTS.find((d) => normName(d.bn) === n || normName(d.name) === n)
                      : undefined;
                    if (hit) chooseDistrict(hit.key);
                    else if (distEdit !== null) {
                      setDistEdit(null);
                      if (distEdit) validate('district', '');
                    }
                  }}
                />
                {distOpen ? null : (
                  <span
                    className={values.district ? 'dco-dchip' : 'dco-dchip wait'}
                    aria-live="polite"
                  >
                    {!values.district
                      ? 'চার্জ অটো বসবে'
                      : estZone
                        ? `${estZone === 'inside_dhaka' ? 'ঢাকার ভিতরে' : 'ঢাকার বাইরে'} · ${delivery === 'Free' ? 'ফ্রি' : delivery}`
                        : null}
                  </span>
                )}
                <svg
                  className="dco-chev"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
                {distOpen ? (
                  <ul className="dco-sug dco-dlist" id="checkout_district_list" role="listbox">
                    {distShown.length ? (
                      distShown.map((d, i) => (
                        <li
                          key={d.key}
                          role="option"
                          aria-selected={d.key === values.district}
                          className={i === distAt ? 'on' : undefined}
                          // mousedown: before the input's blur closes the list
                          onMouseDown={(e) => {
                            e.preventDefault();
                            chooseDistrict(d.key);
                          }}
                          onMouseEnter={() => setDistAt(i)}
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
                <div className="msg">{ERRORS.district}</div>
              </div>
              <div className="note-lite">
                <button
                  type="button"
                  className="note-link"
                  aria-expanded={noteOpen}
                  aria-controls="checkout_note"
                  onClick={() => setNoteOpen((o) => !o)}
                >
                  <span>
                    {!noteOpen && values.note.trim() ? '✓ Note added · edit' : '+ Add a note'}
                  </span>{' '}
                  <small>(optional)</small>
                </button>
                <div className="field" hidden={!noteOpen}>
                  <textarea
                    id="checkout_note"
                    aria-label="Order note"
                    maxLength={NOTE_MAX}
                    rows={2}
                    placeholder="e.g. call before delivery"
                    value={values.note}
                    onChange={(e) => set('note', e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div className="panel dco-pay">
              <h3>Payment method</h3>
              <div className="pay-opts">
                <label
                  className={`pay-opt full${method === 'cod' ? ' on' : ''}${adv ? ' off' : ''}`}
                >
                  <input
                    type="radio"
                    name="pay"
                    value="cod"
                    checked={method === 'cod'}
                    disabled={Boolean(adv)}
                    onChange={() => setPay('cod')}
                  />
                  <span>
                    <b>Cash on Delivery</b>
                    <small>Pay in cash when the parcel arrives</small>
                  </span>
                </label>
                {wallets.map((m) => (
                  <label key={m} className={`pay-opt half${manual === m ? ' on' : ''}`}>
                    <input
                      type="radio"
                      name="pay"
                      value={m}
                      checked={manual === m}
                      onChange={() => {
                        setPay(m);
                        setTrxBad(false);
                      }}
                    />
                    <span>
                      <b>{MANUAL_WALLETS[m].label}</b>
                    </span>
                    <img src={PAY_LOOK[m].logo} alt={MANUAL_WALLETS[m].label} />
                  </label>
                ))}
                {gateway ? (
                  <label className="pay-opt half on">
                    <input type="radio" name="pay" value={gateway} checked readOnly />
                    <span>
                      <b>{ONLINE_METHOD_LABELS[gateway]}</b>
                    </span>
                  </label>
                ) : null}
              </div>
              {adv && quote ? <AdvanceNote amount={adv} total={quote.total} look="ck" /> : null}
              {manual && wallet ? (
                <div
                  className="paybox bn"
                  style={{ '--pc': PAY_LOOK[manual].color } as React.CSSProperties}
                >
                  <div className="pb-head">
                    <img src={PAY_LOOK[manual].logo} alt={MANUAL_WALLETS[manual].label} />
                    <div>
                      <b>
                        {MANUAL_WALLETS[manual].bn}
                        {manual === 'nagad_manual' ? '-এ' : 'ে'} পেমেন্ট করুন
                      </b>
                      <small>
                        {MANUAL_ACCOUNT_KINDS[wallet.kind].action} করুন, তারপর ট্রানজেকশন আইডি দিন
                      </small>
                    </div>
                  </div>
                  <div className="pb-row">
                    <span>পরিমাণ</span>
                    <b>{tk(total)}</b>
                    <CopyButton text={String(total)} />
                  </div>
                  <div className="pb-row">
                    <span>
                      {MANUAL_WALLETS[manual].bn} নম্বর{' '}
                      <em>({MANUAL_ACCOUNT_KINDS[wallet.kind].bn})</em>
                    </span>
                    <b>{wallet.number}</b>
                    <CopyButton text={wallet.number} />
                  </div>
                  <label className={`pb-trx${trxBad ? ' err' : ''}`}>
                    <span>ট্রানজেকশন আইডি (TrxID)</span>
                    <input
                      id="checkout_trx"
                      autoComplete="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      maxLength={12}
                      placeholder="যেমন: 9BX7K2M4QA"
                      value={trx}
                      onChange={(e) => {
                        setTrx(cleanTrxId(e.target.value));
                        setTrxBad(false);
                      }}
                    />
                    <small className="pb-err">সঠিক ট্রানজেকশন আইডি দিন</small>
                  </label>
                </div>
              ) : null}
            </div>
          </div>

          <aside className="summary">
            <h3>Your order</h3>
            <div className="sum-items">
              {!ready ? <div className="si dco-skel" aria-hidden="true" /> : null}
              {items.map((i) => {
                const line = lineFor(i.productId, i.variantId);
                const stock = stockOf(i);
                // as the demo: the option chosen, the pack, how many, the bundle saving ("1 Pc" alone)
                const detail =
                  [
                    line?.variantTitle,
                    packLabel(i),
                    i.qty > 1 ? `× ${i.qty}` : null,
                    line?.discountPercent ? `Save ${line.discountPercent}%` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || '1 Pc';
                return (
                  <div key={i.id} className="si">
                    <div className="im">
                      {i.img ? <img src={i.img} alt="" /> : <span className="ph" />}
                      <b>{i.qty}</b>
                    </div>
                    <div className="t">
                      {line?.name ?? i.title}
                      <small>{detail}</small>
                      {!usable(i) ? (
                        <small className="warn">
                          Needs to be added to your cart again.{' '}
                          <Link href={i.url}>Open product</Link>
                        </small>
                      ) : stock !== null && piecesOf(i) > stock ? (
                        <small className="warn">
                          {stock === 0
                            ? 'Out of stock. Please remove it.'
                            : `Only ${stock} left in stock. Please choose fewer on the product page.`}
                        </small>
                      ) : piecesOf(i) > limitOf(i) ? (
                        <small className="warn">At most {limitOf(i)} of this item per order.</small>
                      ) : null}
                    </div>
                    <div className="p">
                      {tk(line ? line.lineSubtotal - line.lineDiscount : i.price * i.qty)}
                    </div>
                    <button
                      type="button"
                      className="si-rm"
                      aria-label={`Remove ${i.title}`}
                      onClick={() => remove(i.id)}
                    >
                      {X_ICON}
                    </button>
                  </div>
                );
              })}
              {bump && bumpOn ? (
                <div className="si">
                  <div className="im">
                    {bump.image ? <img src={bump.image} alt="" /> : <span className="ph" />}
                    <b>1</b>
                  </div>
                  <div className="t">
                    {bump.name}
                    <small>{['Special offer', bump.variantTitle ?? '1 Pc'].join(' · ')}</small>
                  </div>
                  <div className="p">{tk(bump.price)}</div>
                  <button
                    type="button"
                    className="si-rm"
                    aria-label={`Remove ${bump.name}`}
                    onClick={() => setBumpOn(false)}
                  >
                    {X_ICON}
                  </button>
                </div>
              ) : null}
            </div>
            <div className="totals">
              <div>
                <span>Subtotal</span>
                <span>{tk(subtotal)}</span>
              </div>
              {bundleDiscount ? (
                <div className="disc">
                  <span>Bundle discount</span>
                  <span>-{tk(bundleDiscount)}</span>
                </div>
              ) : null}
              <div>
                <span>Delivery charge</span>
                <span>{delivery}</span>
              </div>
              <div className="grand">
                <span>Total</span>
                <span>{tk(total)}</span>
              </div>
            </div>

            {bump ? (
              <div className={`bump bump-v3${bumpOn ? ' on' : ''}`}>
                <svg className="bump-ants" aria-hidden="true">
                  <rect x="1" y="1" rx="9" ry="9" />
                </svg>
                <div className="bump-body">
                  <div className="bump-img">
                    {bump.image ? <img src={bump.image} alt={bump.name} /> : null}
                  </div>
                  <div>
                    <b className="bn">
                      {bump.name}
                      {bump.variantTitle ? ` (${bump.variantTitle})` : ''}
                    </b>
                    <div className="bump-price">
                      <s>{tk(bump.compareAt)}</s> <strong>{tk(bump.price)}</strong>
                    </div>
                    <small className="bn">একই পার্সেলে যাবে — আলাদা ডেলিভারি চার্জ নেই</small>
                  </div>
                </div>
                <div className="bump-actions bn">
                  {bumpOn ? (
                    <>
                      <span className="bump-done">{CHECK} অ্যাড হয়ে গেছে</span>
                      <button
                        type="button"
                        className="bump-rm"
                        aria-label="নিব না, রিমুভ করুন"
                        onClick={() => setBumpOn(false)}
                      >
                        {X_ICON}
                        রিমুভ
                      </button>
                    </>
                  ) : (
                    <button type="button" className="bump-yes" onClick={() => setBumpOn(true)}>
                      <span className="box" />
                      হ্যাঁ, আমি এটাও নিতে চাই
                    </button>
                  )}
                </div>
              </div>
            ) : null}

            {shownErrors.length && !overLimit.length ? (
              <div role="alert">
                {shownErrors.map((m) => (
                  <p key={m} className="dco-err">
                    {m}
                  </p>
                ))}
              </div>
            ) : null}
            <button
              className="dco-btn dco-submit cod-animate-shake"
              type="submit"
              disabled={
                placing ||
                placed ||
                stale.length > 0 ||
                overStock.length > 0 ||
                overLimit.length > 0 ||
                !quote
              }
              aria-busy={placing}
            >
              {placing || placed
                ? gateway
                  ? `Opening ${ONLINE_METHOD_LABELS[gateway]}…`
                  : 'অর্ডার হচ্ছে…'
                : `অর্ডার কনফার্ম করুন · ${tk(total)}`}
            </button>
            <p className="co-trust bn">দয়া করে ফেক অর্ডার দিবেন না, এতে একজন ব্যবসায়ীর ক্ষতি হয়।</p>
          </aside>
        </form>
      </div>
    </div>
  );
}
