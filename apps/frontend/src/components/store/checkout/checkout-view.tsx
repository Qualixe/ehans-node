'use client';

import {
  type CheckoutItemInput,
  type CheckoutQuote,
  DISTRICTS,
  guessDistrict,
  SHIPPING_ZONES,
  THANAS,
} from '@ehans/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useRef, useState, useTransition } from 'react';
import { myCheckoutDetails } from '@/lib/account/actions';
import { CouponBox } from './coupon-box';
import { checkoutSessionKey, resetCheckoutSession, saveDraft } from './incomplete';
import { placeOrder, quoteCheckout } from '@/lib/checkout-actions';
import { formatPrice } from '@/lib/format';
import { trackEvent } from '@/lib/tracking';
import { useIsClient } from '../hooks';
import { useCart } from '../providers/cart-store';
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
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ERRORS: Record<OrderField, string> = {
  name: 'Please enter your name',
  phone: 'Enter a valid 11-digit mobile number',
  district: 'Please choose your district',
  address: 'Please enter your full address',
};

/** Billing card fields: key, placeholder, full width. */
const BILLING_FIELDS: [OrderField, string, boolean][] = [
  ['name', 'Billing name *', false],
  ['phone', '01XXXXXXXXX *', false],
  ['address', 'House no. / building / street / area *', true],
  ['district', 'District', false],
];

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
  const [billing, setBilling] = useState<Record<OrderField, string>>({
    name: '',
    phone: '',
    address: '',
    district: '',
  });
  const [billingBad, setBillingBad] = useState<Set<OrderField>>(new Set());
  const setBill = (key: OrderField, v: string) => {
    setBilling((b) => ({ ...b, [key]: v }));
    if (billingBad.has(key) && ORDER_RULES[key](v)) {
      setBillingBad((s) => new Set([...s].filter((k) => k !== key)));
    }
  };
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [placing, startPlacing] = useTransition();
  const checkoutTracked = useRef(false);
  const [placed, setPlaced] = useState(false);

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

  const couponPhone =
    couponCode && ORDER_RULES.phone(values.phone) ? normalizePhone(values.phone) : null;

  useEffect(() => {
    const list = JSON.parse(itemsKey) as CheckoutItemInput[];
    if (!list.length) return;
    let cancelled = false;
    const t = window.setTimeout(async () => {
      const result = await quoteCheckout(list, values.district || null, couponCode, couponPhone);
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
    }, 150);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [itemsKey, values.district, couponCode, couponPhone]);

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
    const badBilling = billingOn ? ORDER_FIELDS.filter((f) => !ORDER_RULES[f](billing[f])) : [];
    setBillingBad(new Set(badBilling));
    if (badBilling.length) {
      document.getElementById(`billing_${badBilling[0]}`)?.focus();
      return;
    }
    if (badTerms || stale.length) return;
    setErrors([]);
    startPlacing(async () => {
      const result = await placeOrder({
        mode: 'cart',
        items: orderItems,
        customerName: values.name.trim(),
        phone: normalizePhone(values.phone),
        email: values.email.trim() || null,
        address: fullAddress(values),
        billing: billingOn
          ? {
              name: billing.name.trim(),
              phone: normalizePhone(billing.phone),
              address: `${billing.address.trim()}, ${DISTRICTS.find((d) => d.key === billing.district)?.name ?? ''}`,
            }
          : null,
        district: values.district,
        note: values.note.trim() || null,
        couponCode: quote?.coupon?.code ?? null,
        sessionKey: checkoutSessionKey() || null,
      });
      if ('errors' in result) {
        setErrors(result.errors);
        return;
      }
      setPlaced(true);
      resetCheckoutSession();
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
    if (values.district && !autoFilled) return;
    const guess = guessDistrict(address);
    if (!guess) return;
    setValues((s) => ({ ...s, address, district: guess.district.key, thana: guess.thana ?? '' }));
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
    quote?.lines.find((l) => l.productId === productId && (l.variantId ?? undefined) === variantId);

  const empty = ready && items.length === 0 && !placed;
  const zone = quote?.zone ? SHIPPING_ZONES[quote.zone].label : null;
  const delivery = !quote
    ? '…'
    : quote.freeShipping
      ? 'Free'
      : quote.zone
        ? formatPrice(quote.shipping)
        : 'Select district';
  const thanas = THANAS[values.district] ?? [];

  return (
    <section className="ck-section">
      <div className="ck-head">
        <h1 className="ck-title">Checkout</h1>
        <nav className="ck-crumbs" aria-label="Breadcrumb">
          <Link href="/">Home</Link>
          <span aria-hidden="true">›</span>
          <span aria-current="page">Checkout</span>
        </nav>
      </div>
      <div className="container">
        <div className="cart-page-empty" hidden={!empty}>
          <p className="cart-page-empty-title">Your cart is empty</p>
          <p className="cart-page-empty-text">Add something to your cart to check out.</p>
          <Link href="/collections" className="btn primary-btn">
            continue shopping
          </Link>
        </div>

        <div hidden={empty || !ready}>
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
                                onClick={() => setQty(i.id, i.qty + 1)}
                              >
                                +
                              </button>
                            </div>
                            <b className="ck-item-price">
                              {formatPrice(
                                line ? line.lineSubtotal - line.lineDiscount : i.price * i.qty,
                              )}
                            </b>
                          </div>
                          {!usable(i) ? (
                            <p className="ck-error-text">
                              Needs to be added to your cart again.{' '}
                              <Link href={i.url}>Open product</Link>
                            </p>
                          ) : null}
                        </div>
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

              <div className="ck-card">
                <button
                  type="button"
                  className="ck-billing-toggle"
                  aria-expanded={billingOn}
                  aria-controls="checkout_billing"
                  onClick={() => setBillingOn((o) => !o)}
                >
                  <span className="ck-card-title">Billing address</span>
                  <span className={`ck-radio${billingOn ? ' on' : ''}`} aria-hidden="true"></span>
                </button>
                {billingOn ? (
                  <div id="checkout_billing" className="ck-fields ck-billing">
                    <p className="ck-wide ck-billing-note">
                      Only if the bill should go to someone else. The order is still delivered to
                      the shipping address.
                    </p>
                    {BILLING_FIELDS.map(([key, placeholder, wide]) => (
                      <div
                        key={key}
                        className={`ck-field${wide ? ' ck-wide' : ''}${billingBad.has(key) ? ' invalid' : ''}`}
                      >
                        <label htmlFor={`billing_${key}`} className="ck-sr">
                          {placeholder}
                        </label>
                        {key === 'district' ? (
                          <select
                            id="billing_district"
                            value={billing.district}
                            onChange={(e) => setBill('district', e.target.value)}
                          >
                            <option value="">Select district *</option>
                            {SORTED.map((d) => (
                              <option key={d.key} value={d.key}>
                                {d.name} — {d.bn}
                              </option>
                            ))}
                          </select>
                        ) : key === 'phone' ? (
                          <div className="ck-phone">
                            <span className="ck-phone-code">88</span>
                            <input
                              id="billing_phone"
                              type="tel"
                              inputMode="numeric"
                              maxLength={20}
                              placeholder={placeholder}
                              value={billing.phone}
                              onChange={(e) => setBill('phone', e.target.value)}
                            />
                          </div>
                        ) : (
                          <input
                            id={`billing_${key}`}
                            maxLength={key === 'name' ? 100 : 400}
                            placeholder={placeholder}
                            value={billing[key]}
                            onChange={(e) => setBill(key, e.target.value)}
                          />
                        )}
                        <p className="ck-error-text">{ERRORS[key]}</p>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>

            <div className="ck-col">
              <div className="ck-card">
                <h2 className="ck-card-title">Payment method</h2>
                <div className="ck-pay">
                  <label className="ck-pay-option on">
                    <input type="radio" name="payment_method" value="cod" defaultChecked />
                    <span className="ck-pay-icon" aria-hidden="true">
                      ৳
                    </span>
                    Cash on delivery
                    <span className="ck-pay-check" aria-hidden="true">
                      ✓
                    </span>
                  </label>
                </div>
              </div>

              <div className="ck-card ck-card-flush">
                <button
                  type="button"
                  className="ck-collapse"
                  aria-expanded={couponOpen}
                  onClick={() => setCouponOpen((o) => !o)}
                >
                  Have any coupon or gift voucher?
                  <span aria-hidden="true">{couponOpen ? '︿' : '﹀'}</span>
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
                  <span>{quote ? formatPrice(quote.subtotal) : '…'}</span>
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
                  <span>{quote ? formatPrice(quote.total) : '…'}</span>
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

              {errors.length ? (
                <div role="alert">
                  {errors.map((m) => (
                    <p key={m} className="ck-error-text ck-show">
                      {m}
                    </p>
                  ))}
                </div>
              ) : null}

              <button
                className="ck-place"
                type="submit"
                disabled={placing || placed || stale.length > 0 || !quote}
                aria-busy={placing}
              >
                {placing || placed
                  ? 'Placing your order…'
                  : `Place order${quote ? ` · ${formatPrice(quote.total)}` : ''}`}
              </button>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
