'use client';

import {
  type CheckoutItemInput,
  type CheckoutQuote,
  advanceFor,
  type CheckoutPaymentMethod,
  deliveryFee,
  DISTRICTS,
  guessDistrict,
  MAX_QUANTITY_PER_ITEM,
  ONLINE_METHOD_LABELS,
  type PaymentPlan,
  SHIPPING_ZONES,
  THANAS,
} from '@ehans/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  type FormEvent,
  useEffect,
  useRef,
  useState,
  useTransition,
  useSyncExternalStore,
} from 'react';
import { myCheckoutDetails } from '@/lib/account/actions';
import { AddressPreview } from './address-preview';
import {
  type Billing,
  BillingCard,
  type BillingField,
  billingPayload,
  billingProblems,
  EMPTY_BILLING,
} from './billing-card';
import { CouponBox } from './coupon-box';
import { checkoutSessionKey, resetCheckoutSession, saveDraft } from './incomplete';
import { gatewayReturnUrl, goToGateway, usePaymentOptions } from './payment';
import { AdvanceNote, OtpBox } from './checkout-guards';
import { availableGateways, GatewayIcon, PlanPicker } from './payment-choice';
import { placeOrder } from '@/lib/checkout-actions';
import { quoteCheckout } from '@/lib/checkout-quote';
import { formatPrice } from '@/lib/format';
import { trackEvent } from '@/lib/tracking';
import { useIsClient } from '../hooks';
import { useCart } from '../providers/cart-store';
import { useStoreSettings } from '../providers/store-settings';
import {
  ORDER_FIELDS,
  ORDER_RULES,
  type OrderField,
  confirmationUrl,
  normalizePhone,
} from './order-form';

type Values = Record<OrderField | 'note' | 'email' | 'thana', string>;

const SORTED = [...DISTRICTS].sort((a, b) => a.name.localeCompare(b.name));
const NOTE_MAX = 500;
/** The address doesn't change while the page is open: nothing to subscribe to. */
const noSubscribe = () => () => undefined;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ERRORS: Record<OrderField, string> = {
  name: 'Please enter your name',
  phone: 'Enter a valid 11-digit mobile number',
  district: 'Please choose your district',
  address: 'Please enter your full address',
};

/** The address sent with the order: what was typed, plus the chosen thana if it isn't in it. */
const fullAddress = (v: Values) => {
  const address = v.address.trim();
  return v.thana && !address.toLowerCase().includes(v.thana.toLowerCase())
    ? `${address}, ${v.thana}`
    : address;
};

/**
 * Cart checkout: order review, shipping address (district and thana filled in from the
 * address as the shopper types), cash on delivery, coupon, totals priced by the API, notes and
 * the store policies.
 */
export function CheckoutView() {
  const { items, count, clear, setQty, remove } = useCart();
  const store = useStoreSettings();
  const ready = useIsClient();
  const router = useRouter();
  const [values, setValues] = useState<Values>({
    name: '',
    phone: '',
    email: '',
    address: '',
    district: '',
    thana: '',
    note: '',
  });
  const [invalid, setInvalid] = useState<Set<OrderField | 'email' | 'terms'>>(new Set());
  const [errors, setErrors] = useState<string[]>([]);
  const [quote, setQuote] = useState<CheckoutQuote | null>(null);
  const [couponCode, setCouponCode] = useState<string | null>(null);
  const [quotedCode, setQuotedCode] = useState<string | null>(null);
  const [couponOpen, setCouponOpen] = useState(true);
  const [agreed, setAgreed] = useState(true);
  // the district / thana came from the address (typing more may change them again)
  const [autoFilled, setAutoFilled] = useState(false);
  // "Billing address": a different name / phone / address for the bill (optional)
  const [billingOn, setBillingOn] = useState(false);
  const [billing, setBilling] = useState<Billing>(EMPTY_BILLING);
  const [billingBad, setBillingBad] = useState<Set<BillingField>>(new Set());
  const setBill = (key: BillingField, v: string) => {
    const next = { ...billing, [key]: v };
    // another district (or country) has its own thanas
    if (key === 'district' || key === 'country') next.thana = '';
    setBilling(next);
    // re-check only what was already marked wrong
    if (billingBad.size) {
      const still = new Set(billingProblems(next));
      setBillingBad((s) => new Set([...s].filter((k) => still.has(k))));
    }
  };
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [placing, startPlacing] = useTransition();
  const checkoutTracked = useRef(false);
  const [placed, setPlaced] = useState(false);
  // Settings → Payments: bKash next to cash on delivery when it is switched on
  const payments = usePaymentOptions();
  const [pay, setPay] = useState<CheckoutPaymentMethod>('cod');
  const gateways = availableGateways(payments);
  // Fraud & security: a risky number pays this much online first (no cash on delivery)
  const adv = quote?.advanceRequired ?? null;
  // the chosen online gateway, while it is switched on (else cash on delivery; never for `adv`)
  const online = pay !== 'cod' && payments[pay] ? pay : adv ? (gateways[0]?.key ?? null) : null;
  // Fraud & security OTP: the code texted to the phone
  const [otpCode, setOtpCode] = useState('');
  const [otpMissing, setOtpMissing] = useState(false);
  const gatewayLabel = online ? ONLINE_METHOD_LABELS[online] : '';
  // bKash: pay part now (50 / 75 %) or all of it; the rest is cash on delivery
  const [plan, setPlan] = useState<PaymentPlan>(50);

  // back from bKash without paying: say why (the bag is still here)
  // (read from the address while rendering, not copied into state inside an effect)
  const paymentError = useSyncExternalStore(
    noSubscribe,
    () => new URLSearchParams(window.location.search).get('payment_error')?.slice(0, 300) ?? null,
    () => null,
  );
  const shownErrors = errors.length ? errors : paymentError ? [paymentError] : [];

  // carts from before checkout existed have no product ids: those lines must be added again
  // (or ids in an older format, e.g. a cart saved by an earlier version of the shop)
  const usable = (i: (typeof items)[number]) =>
    Boolean(i.productId && UUID.test(i.productId) && (!i.variantId || UUID.test(i.variantId)));
  const stale = items.filter((i) => !usable(i));
  const orderItems: CheckoutItemInput[] = items
    .filter(usable)
    .map((i) => ({ productId: i.productId!, variantId: i.variantId ?? null, quantity: i.qty }));
  const itemsKey = JSON.stringify(orderItems);

  // signed in: start from the saved profile (fields the shopper already typed win)
  useEffect(() => {
    let cancelled = false;
    void myCheckoutDetails().then((d) => {
      if (cancelled) return;
      setSignedIn(Boolean(d));
      if (!d) return;
      setValues((v) => ({
        ...v,
        name: v.name || d.name,
        phone: v.phone || d.phone,
        address: v.address || d.address,
        district: v.district || d.district,
      }));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // a valid phone goes with the quote: the per-customer coupon limit and the advance rule need it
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
          couponCode,
          quotePhone,
          null,
          true,
        );
        if (cancelled) return;
        setQuotedCode(couponCode);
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
        } else {
          setQuote(null);
          setErrors([result.error]);
        }
        // the first quote goes out at once; later changes (typing, quantities) wait a moment
      },
      checkoutTracked.current ? 150 : 0,
    );
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [itemsKey, values.district, couponCode, quotePhone]);

  const mark = (field: OrderField | 'email' | 'terms', ok: boolean) => {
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
  const emailOk = (v = values.email) => !v.trim() || EMAIL.test(v.trim());

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const bad = ORDER_FIELDS.filter((f) => !validate(f));
    const badEmail = !mark('email', emailOk());
    const badTerms = !mark('terms', agreed);
    if (bad.length || badEmail) {
      document.getElementById(`checkout_${bad[0] ?? 'email'}`)?.focus();
      return;
    }
    const badBilling = billingOn ? billingProblems(billing) : [];
    setBillingBad(new Set(badBilling));
    if (badBilling.length) {
      document.getElementById(`billing_${badBilling[0]}`)?.focus();
      return;
    }
    if (badTerms || stale.length || overStock.length || overLimit.length) return;
    if (quote?.otpRequired && otpCode.length !== 6) {
      setOtpMissing(true);
      document.getElementById('ck-otp')?.focus();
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
        email: values.email.trim() || null,
        address: fullAddress(values),
        billing: billingOn ? billingPayload(billing) : null,
        district: values.district,
        note: values.note.trim() || null,
        couponCode: quote?.coupon?.code ?? null,
        sessionKey: checkoutSessionKey() || null,
        paymentMethod: online ?? 'cod',
        paymentPlan: online && !adv ? plan : undefined,
        paymentReturnUrl: online ? gatewayReturnUrl(online) : null,
        otpCode: quote?.otpRequired ? otpCode : null,
        advanceOnly: !!adv,
      });
      if ('errors' in result) {
        setErrors(result.errors);
        return;
      }
      setPlaced(true);
      resetCheckoutSession();
      if (result.order.redirectUrl) {
        // pay on bKash's page; the cart is emptied once bKash confirms the payment
        goToGateway(result.order.redirectUrl, result.order.number, true);
        return;
      }
      router.push(confirmationUrl(result.order));
      clear();
    });
  };

  // a valid phone saves the draft for the order panel's "Incomplete orders"
  useEffect(() => {
    if (placed) return;
    saveDraft({
      name: values.name,
      phone: values.phone,
      address: fullAddress(values),
      district: values.district,
      items: JSON.parse(itemsKey) as CheckoutItemInput[],
    });
  }, [values, itemsKey, placed]);

  const set = (field: keyof Values, v: string) => {
    setValues((s) => ({ ...s, [field]: v }));
    if (field in ORDER_RULES && (field === 'district' || invalid.has(field as OrderField))) {
      validate(field as OrderField, v);
    }
    if (field === 'email' && invalid.has('email')) mark('email', emailOk(v));
  };

  // typing the address fills in the district and thana (until the shopper picks one by hand)
  const onAddress = (address: string) => {
    set('address', address);
    // whatever the address names wins (even over a district picked earlier or from the
    // profile): a hand-picked district only changes again when the address names another one
    const guess = guessDistrict(address);
    if (!guess) return;
    setValues((s) => {
      const sameDistrict = s.district === guess.district.key;
      // keep a thana chosen by hand when the address doesn't name one
      const thana = guess.thana ?? (sameDistrict ? s.thana : '');
      if (sameDistrict && thana === s.thana) return { ...s, address };
      return { ...s, address, district: guess.district.key, thana };
    });
    setAutoFilled(true);
    mark('district', true);
  };

  const pickDistrict = (key: string) => {
    setAutoFilled(false);
    setValues((s) => ({
      ...s,
      district: key,
      thana: THANAS[key]?.includes(s.thana) ? s.thana : '',
    }));
    validate('district', key);
  };

  const field = (name: OrderField | 'email') => (invalid.has(name) ? ' invalid' : '');
  const linePrice = (productId: string | undefined, variantId: string | undefined) =>
    // a cart line without a variant matches the product's only (default) variant
    quote?.lines.find(
      (l) => l.productId === productId && (variantId === undefined || l.variantId === variantId),
    );
  /** Units in stock for a cart line (from the last quote), null while unknown. */
  const stockOf = (i: (typeof items)[number]) => linePrice(i.productId, i.variantId)?.stock ?? null;
  /** The most of one line that can be ordered: the stock (when known), at most 10 per item. */
  const maxFor = (i: (typeof items)[number]) =>
    Math.min(MAX_QUANTITY_PER_ITEM, stockOf(i) ?? MAX_QUANTITY_PER_ITEM);
  const overLimit = items.filter((i) => usable(i) && i.qty > MAX_QUANTITY_PER_ITEM);
  const overStock = items.filter((i) => {
    const stock = stockOf(i);
    return usable(i) && stock !== null && i.qty > stock;
  });

  const empty = ready && items.length === 0 && !placed;
  // until the API's quote arrives (a moment), totals come from the cart's own prices and the
  // delivery charge in Store settings; the order is always priced by the API
  const estZone = DISTRICTS.find((d) => d.key === values.district)?.zone ?? null;
  const estSubtotal = items.filter(usable).reduce((n, i) => n + i.price * i.qty, 0);
  const estDelivery = estZone ? deliveryFee(estZone, store) : 0;
  const zoneKey = quote ? quote.zone : estZone;
  const zone = zoneKey ? SHIPPING_ZONES[zoneKey].label : null;
  const delivery = quote
    ? quote.freeShipping || (quote.zone && quote.shipping === 0)
      ? 'Free'
      : quote.zone
        ? formatPrice(quote.shipping)
        : 'Select district'
    : estZone
      ? formatPrice(estDelivery)
      : 'Select district';
  const subtotalShown = quote ? quote.subtotal : estSubtotal;
  const totalShown = quote ? quote.total : estSubtotal + estDelivery;
  const thanas = THANAS[values.district] ?? [];

  return (
    <section className="ck-section">
      {/* title on computers; on phones it is for screen readers only */}
      <div className="ck-head">
        <h1 className="ck-title">Checkout</h1>
      </div>
      <div className="container">
        <div className="cart-page-empty" hidden={!empty}>
          <p className="cart-page-empty-title">Your cart is empty</p>
          <p className="cart-page-empty-text">Add something to your cart to check out.</p>
          <Link href="/collections" className="btn primary-btn">
            continue shopping
          </Link>
        </div>

        <div hidden={empty}>
          {signedIn === false ? (
            <div className="ck-account">
              <p>
                Have an account?
                <span className="ck-account-more"> Log in or register to save your address.</span>
              </p>
              <div className="ck-account-btns">
                <Link className="ck-btn ck-btn-outline" href="/account/login?next=/checkout">
                  Login
                </Link>
                <Link className="ck-btn" href="/account/register?next=/checkout">
                  Register
                </Link>
              </div>
            </div>
          ) : null}

          <form className="ck-grid" noValidate onSubmit={onSubmit}>
            <div className="ck-col">
              <div className="ck-card">
                <h2 className="ck-card-title">Order review</h2>
                <div className="ck-items">
                  {!ready ? (
                    <div className="ck-item ck-item-loading" aria-hidden="true">
                      <span className="ck-item-img"></span>
                      <span className="ck-item-info">
                        <span className="ck-skel"></span>
                        <span className="ck-skel short"></span>
                      </span>
                    </div>
                  ) : null}
                  {items.map((i) => {
                    const line = linePrice(i.productId, i.variantId);
                    return (
                      <div key={i.id} className="ck-item">
                        <Link href={i.url} className="ck-item-img">
                          {i.img ? <img src={i.img} alt="" /> : null}
                        </Link>
                        <div className="ck-item-info">
                          <Link href={i.url} className="ck-item-name">
                            {i.title}
                          </Link>
                          {line?.discountPercent ? (
                            <p className="ck-item-offer">
                              Bundle offer · Save {line.discountPercent}%
                            </p>
                          ) : null}
                          <div className="ck-item-row">
                            <span>Qty:</span>
                            <div className="ck-qty">
                              <button
                                type="button"
                                aria-label="Decrease quantity"
                                disabled={i.qty <= 1}
                                onClick={() => setQty(i.id, i.qty - 1)}
                              >
                                −
                              </button>
                              <span aria-live="polite">{i.qty}</span>
                              <button
                                type="button"
                                aria-label="Increase quantity"
                                disabled={i.qty >= maxFor(i)}
                                onClick={() => setQty(i.id, i.qty + 1)}
                              >
                                +
                              </button>
                            </div>
                            <span className="ck-item-price">
                              × {formatPrice(line ? line.unitPrice : i.price)}
                            </span>
                          </div>
                          {usable(i) &&
                          i.qty > MAX_QUANTITY_PER_ITEM &&
                          (stockOf(i) === null || i.qty <= stockOf(i)!) ? (
                            <p className="ck-stock-warn" role="alert">
                              You can order up to {MAX_QUANTITY_PER_ITEM} of one item at a time.{' '}
                              <button
                                type="button"
                                onClick={() => setQty(i.id, MAX_QUANTITY_PER_ITEM)}
                              >
                                Change to {MAX_QUANTITY_PER_ITEM}
                              </button>
                            </p>
                          ) : null}
                          {usable(i) && stockOf(i) !== null && i.qty > stockOf(i)! ? (
                            <p className="ck-stock-warn" role="alert">
                              {stockOf(i) === 0 ? (
                                'Out of stock. Please remove it to order the rest.'
                              ) : (
                                <>
                                  Only {stockOf(i)} left in stock.{' '}
                                  <button type="button" onClick={() => setQty(i.id, stockOf(i)!)}>
                                    Change to {stockOf(i)}
                                  </button>
                                </>
                              )}
                            </p>
                          ) : null}
                          {!usable(i) ? (
                            <p className="ck-error-text">
                              Needs to be added to your cart again.{' '}
                              <Link href={i.url}>Open product</Link>
                            </p>
                          ) : null}
                        </div>
                        <b className="ck-item-total">
                          {formatPrice(
                            line ? line.lineSubtotal - line.lineDiscount : i.price * i.qty,
                          )}
                        </b>
                        <button
                          type="button"
                          className="ck-item-remove"
                          aria-label={`Remove ${i.title}`}
                          onClick={() => remove(i.id)}
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M9 3h6l1 2h4v2H4V5h4l1-2Zm-3 6h12l-1 12H7L6 9Z" />
                          </svg>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="ck-card">
                <h2 className="ck-card-title">Shipping address</h2>
                <div className="ck-fields">
                  <div className={`ck-field${field('name')}`}>
                    <label htmlFor="checkout_name" className="ck-sr">
                      Full name
                    </label>
                    <input
                      id="checkout_name"
                      autoComplete="name"
                      maxLength={100}
                      placeholder="Your full name *"
                      value={values.name}
                      onChange={(e) => set('name', e.target.value)}
                      onBlur={() => values.name && validate('name')}
                    />
                    <p className="ck-error-text">{ERRORS.name}</p>
                  </div>
                  <div className={`ck-field${field('phone')}`}>
                    <label htmlFor="checkout_phone" className="ck-sr">
                      Mobile number
                    </label>
                    <div className="ck-phone">
                      <span className="ck-phone-code">88</span>
                      <input
                        id="checkout_phone"
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel-national"
                        maxLength={20}
                        placeholder="01XXXXXXXXX *"
                        value={values.phone}
                        onChange={(e) => set('phone', e.target.value)}
                        onBlur={() => values.phone && validate('phone')}
                      />
                    </div>
                    <p className="ck-error-text">{ERRORS.phone}</p>
                  </div>
                  {quote?.otpRequired ? (
                    <>
                      <OtpBox phone={quotePhone} code={otpCode} onCode={setOtpCode} look="ck" />
                      {otpMissing && otpCode.length !== 6 ? (
                        <p className="ck-error-text ck-show ck-wide">
                          Please type the 6-digit code we texted to your phone (tap Send code).
                        </p>
                      ) : null}
                    </>
                  ) : null}
                  <div className={`ck-field ck-wide${field('email')}`}>
                    <label htmlFor="checkout_email" className="ck-sr">
                      Email (optional)
                    </label>
                    <input
                      id="checkout_email"
                      type="email"
                      autoComplete="email"
                      maxLength={254}
                      placeholder="example@gmail.com (optional)"
                      value={values.email}
                      onChange={(e) => set('email', e.target.value)}
                      onBlur={() => mark('email', emailOk())}
                    />
                    <p className="ck-error-text">Please enter a valid email address</p>
                  </div>
                  <AddressPreview
                    text={[
                      fullAddress(values),
                      DISTRICTS.find((d) => d.key === values.district)?.name,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  />
                  <div className={`ck-field ck-wide${field('address')}`}>
                    <label htmlFor="checkout_address" className="ck-sr">
                      Address
                    </label>
                    <input
                      id="checkout_address"
                      autoComplete="street-address"
                      maxLength={450}
                      placeholder="House no. / building / street / area *"
                      value={values.address}
                      onChange={(e) => onAddress(e.target.value)}
                      onBlur={() => values.address && validate('address')}
                    />
                    <p className="ck-error-text">{ERRORS.address}</p>
                  </div>
                  <div className={`ck-field${field('district')}`}>
                    <label htmlFor="checkout_district" className="ck-sr">
                      District
                    </label>
                    <select
                      id="checkout_district"
                      value={values.district}
                      onChange={(e) => pickDistrict(e.target.value)}
                    >
                      <option value="">Select district *</option>
                      {SORTED.map((d) => (
                        <option key={d.key} value={d.key}>
                          {d.name} — {d.bn}
                        </option>
                      ))}
                    </select>
                    <p className="ck-error-text">{ERRORS.district}</p>
                  </div>
                  <div className="ck-field">
                    <label htmlFor="checkout_thana" className="ck-sr">
                      Thana (optional)
                    </label>
                    <select
                      id="checkout_thana"
                      value={values.thana}
                      disabled={!thanas.length}
                      onChange={(e) => {
                        setAutoFilled(false);
                        set('thana', e.target.value);
                      }}
                    >
                      <option value="">Select thana (optional)</option>
                      {[...thanas].sort().map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                {autoFilled && values.district ? (
                  <p className="ck-hint" aria-live="polite">
                    District{values.thana ? ' and thana' : ''} filled in from your address
                    {zone ? ` · ${zone}` : ''}. Change {values.thana ? 'them' : 'it'} if needed.
                  </p>
                ) : null}
              </div>

              <BillingCard
                on={billingOn}
                onToggle={() => setBillingOn((o) => !o)}
                value={billing}
                bad={billingBad}
                onChange={setBill}
              />
            </div>

            <div className="ck-col">
              <div className="ck-card">
                <h2 className="ck-card-title">Payment method</h2>
                <div className="ck-pay">
                  <label className={`ck-pay-option${online ? '' : ' on'}`}>
                    <input
                      type="radio"
                      name="payment_method"
                      value="cod"
                      checked={!online}
                      disabled={!!adv}
                      onChange={() => setPay('cod')}
                    />
                    <span className="ck-pay-icon" aria-hidden="true">
                      <img src="/assets/icons/cash-on-delivery.svg" alt="" />
                    </span>
                    Cash on delivery
                    {!online ? (
                      <span className="ck-pay-check" aria-hidden="true">
                        ✓
                      </span>
                    ) : null}
                  </label>
                  {gateways.map((g) => (
                    <label key={g.key} className={`ck-pay-option${online === g.key ? ' on' : ''}`}>
                      <input
                        type="radio"
                        name="payment_method"
                        value={g.key}
                        checked={online === g.key}
                        onChange={() => setPay(g.key)}
                      />
                      <span className="ck-pay-icon ck-pay-bkash" aria-hidden="true">
                        <GatewayIcon method={g.key} />
                      </span>
                      {g.label}
                      {online === g.key ? (
                        <span className="ck-pay-check" aria-hidden="true">
                          ✓
                        </span>
                      ) : null}
                    </label>
                  ))}
                </div>
                {adv && quote ? <AdvanceNote amount={adv} total={quote.total} look="ck" /> : null}
                {online && !adv ? (
                  <>
                    <PlanPicker
                      plan={plan}
                      onChange={setPlan}
                      total={quote?.total ?? null}
                      look="ck"
                    />
                    <p className="ck-pay-note">
                      You&apos;ll pay on {gatewayLabel}&apos;s secure page. Your order is confirmed
                      once the payment is approved.
                    </p>
                  </>
                ) : null}
              </div>

              <div className="ck-card ck-card-flush">
                <button
                  type="button"
                  className="ck-collapse"
                  aria-expanded={couponOpen}
                  onClick={() => setCouponOpen((o) => !o)}
                >
                  Have any coupon or gift voucher?
                  <span className={`ck-chevron${couponOpen ? ' open' : ''}`} aria-hidden="true">
                    <svg viewBox="0 0 24 24">
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </span>
                </button>
                {couponOpen ? (
                  <div className="ck-coupon">
                    <CouponBox
                      look="checkout"
                      defaultOpen
                      code={couponCode}
                      applied={quote?.coupon ?? null}
                      error={quote?.couponError ?? null}
                      checking={couponCode !== null && quotedCode !== couponCode}
                      onApply={setCouponCode}
                      onRemove={() => setCouponCode(null)}
                    />
                  </div>
                ) : null}
              </div>

              <div className="ck-card ck-totals">
                <div className="ck-total-row">
                  <span>Sub total ({count})</span>
                  <span>{formatPrice(subtotalShown)}</span>
                </div>
                {quote?.bundleDiscount ? (
                  <div className="ck-total-row">
                    <span>Bundle discount</span>
                    <span>- {formatPrice(quote.bundleDiscount)}</span>
                  </div>
                ) : null}
                {quote?.coupon?.discount ? (
                  <div className="ck-total-row">
                    <span>Coupon ({quote.coupon.code})</span>
                    <span>- {formatPrice(quote.coupon.discount)}</span>
                  </div>
                ) : null}
                <div className="ck-total-row">
                  <span>Delivery cost{zone ? ` (${zone})` : ''}</span>
                  <span>{delivery}</span>
                </div>
                <div className="ck-total-row ck-grand">
                  <span>Total</span>
                  <span>{formatPrice(totalShown)}</span>
                </div>
              </div>

              <div className="ck-card">
                <h2 className="ck-card-title">
                  <label htmlFor="checkout_note">
                    Special notes <small>(optional)</small>
                  </label>
                </h2>
                <textarea
                  id="checkout_note"
                  className="ck-note"
                  rows={3}
                  maxLength={NOTE_MAX}
                  placeholder="Delivery instructions, preferred time, etc."
                  value={values.note}
                  onChange={(e) => set('note', e.target.value)}
                />
                <p className="ck-count">
                  {values.note.length} / {NOTE_MAX} characters
                </p>
              </div>

              <label className={`ck-terms${invalid.has('terms') ? ' invalid' : ''}`}>
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => {
                    setAgreed(e.target.checked);
                    if (e.target.checked) mark('terms', true);
                  }}
                />
                <span>
                  I have read and agree to the{' '}
                  <Link href="/policies/privacy-policy#terms" target="_blank">
                    Terms and Conditions
                  </Link>
                  ,{' '}
                  <Link href="/policies/privacy-policy#privacy" target="_blank">
                    Privacy Policy
                  </Link>{' '}
                  &amp;{' '}
                  <Link href="/policies/privacy-policy#refund" target="_blank">
                    Refund and Return Policy
                  </Link>
                  .
                </span>
              </label>
              {invalid.has('terms') ? (
                <p className="ck-error-text ck-show">Please agree to the store policies.</p>
              ) : null}

              {/* over the per-item limit the quote is refused too: the note above says it */}
              {shownErrors.length && !overLimit.length ? (
                <div role="alert">
                  {shownErrors.map((m) => (
                    <p key={m} className="ck-error-text ck-show">
                      {m}
                    </p>
                  ))}
                </div>
              ) : null}

              {overLimit.length && !overStock.length ? (
                <p className="ck-error-text ck-show" role="alert">
                  You can order up to {MAX_QUANTITY_PER_ITEM} of one item at a time. Change the
                  quantity above.
                </p>
              ) : null}
              {overStock.length ? (
                <p className="ck-error-text ck-show" role="alert">
                  {overStock.length === 1
                    ? `Not enough stock for “${overStock[0]!.title}”. Change the quantity above.`
                    : 'Some products don’t have enough stock. Change the quantities above.'}
                </p>
              ) : null}
              <button
                className="ck-place"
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
                  ? online
                    ? `Opening ${gatewayLabel}…`
                    : 'Placing your order…'
                  : online
                    ? `Pay ${quote ? `${formatPrice(adv ? Math.min(adv, quote.total) : advanceFor(quote.total, plan))} ` : ''}with ${ONLINE_METHOD_LABELS[online].replace(/ \(.*\)$/, '')}`
                    : `Place order · ${formatPrice(totalShown)}`}
              </button>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
