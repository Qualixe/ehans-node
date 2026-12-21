'use client';

import {
  type OrderConfirmation,
  PAYMENT_METHOD_LABELS,
  type PostOffer,
  postOfferBadge,
  postOfferPackPrice,
  savedPercent,
} from '@ehans/shared';
import Link from 'next/link';
import { type ReactNode, useEffect, useRef, useState, useTransition } from 'react';
import { postOfferAction } from '@/lib/checkout-actions';
import { celebrate } from './confetti';

/** The demo's money format: ৳1,520 */
const tk = (n: number) => `৳${Math.round(n).toLocaleString('en-US')}`;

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
const CHECK = <Icon w={3} d={<path d="M20 6 9 17l-5-5" />} />;
const X_ICON = <Icon w={2.4} d={<path d="M18 6 6 18M6 6l12 12" />} />;

/** Orders whose confetti already played in this browser (it plays once, right after ordering). */
const SEEN_KEY = 'ehans-thank-you-seen';
function firstVisit(number: string): boolean {
  try {
    const seen = JSON.parse(window.localStorage.getItem(SEEN_KEY) ?? '[]') as string[];
    if (seen.includes(number)) return false;
    window.localStorage.setItem(SEEN_KEY, JSON.stringify([number, ...seen].slice(0, 20)));
    return true;
  } catch {
    return false;
  }
}

/** What the shopper picked on the offer card, priced as the API will price it. */
interface OfferPick {
  variantId: string | null;
  quantity: number;
  title: string | null;
  image: string | null;
  total: number;
  compareAt: number;
  /** the badge text, or null when nothing is saved */
  badge: string | null;
}

function pickOf(offer: PostOffer, variantId: string | null, quantity: number): OfferPick {
  const variant = offer.variants.find((v) => v.id === variantId);
  const pack = offer.packs.find((p) => p.quantity === quantity) ?? null;
  const { total, compareAt } = postOfferPackPrice(
    variant?.price ?? offer.compareAt,
    pack,
    offer.percent,
    variant ? variant.compareAt : offer.was,
  );
  // no extra discount set: the badge shows what this pick saves (its pack or "was" price)
  const saved = offer.percent > 0 ? offer.percent : savedPercent(total, compareAt);
  const badge =
    saved <= 0
      ? null
      : offer.percent > 0
        ? (offer.badge ?? postOfferBadge(null, offer.percent))
        : postOfferBadge(offer.badgeText, saved);
  return {
    variantId: variant?.id ?? offer.variantId,
    quantity: pack ? pack.quantity : 1,
    title: variant?.title ?? offer.variantTitle,
    image: variant?.image ?? offer.image,
    total,
    compareAt,
    badge,
  };
}

/** "Deliver to": the address, plus the district unless the customer already wrote it. */
const deliverTo = (o: OrderConfirmation) =>
  o.city && !o.address.toLowerCase().includes(o.city.toLowerCase())
    ? `${o.address}, ${o.city}`
    : o.address;

/**
 * Thank-you page (client's storefront demo pageThanks): the order, a one-time offer at
 * the percent set in Marketing → Discounts → Thank-you offer, for the same parcel (variant and
 * pack to choose), added in one tap (with an undo),
 * and confetti on the first visit.
 */
export function ThankYouView({
  order: initial,
  token,
  children,
}: {
  order: OrderConfirmation;
  token: string;
  /** extra blocks under the order (online payment note, purchase tracking) */
  children?: ReactNode;
}) {
  const [order, setOrder] = useState(initial);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  // first view: the offer's space stays closed for a second, then opens and the card zooms in
  const [phase, setPhase] = useState<'wait' | 'open' | 'in'>(initial.postOffer ? 'wait' : 'in');
  const [height, setHeight] = useState<number | undefined>(undefined);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (firstVisit(initial.number)) celebrate();
  }, [initial.number]);

  useEffect(() => {
    if (phase !== 'wait') return;
    const open = window.setTimeout(() => {
      setHeight(boxRef.current?.scrollHeight);
      setPhase('open');
    }, 1000);
    return () => window.clearTimeout(open);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'open') return;
    const done = window.setTimeout(() => {
      setHeight(undefined);
      setPhase('in');
    }, 420);
    return () => window.clearTimeout(done);
  }, [phase]);

  const offer = order.postOffer;
  const [variantId, setVariantId] = useState<string | null>(initial.postOffer?.variantId ?? null);
  const [quantity, setQuantity] = useState(1);
  const pick = offer ? pickOf(offer, variantId, quantity) : null;
  // a pack bigger than the chosen variant's stock can't be taken
  const shelf = offer?.variants.length
    ? (offer.variants.find((v) => v.id === pick?.variantId)?.stock ?? 0)
    : (offer?.stock ?? 0);

  const act = (action: 'add' | 'undo' | 'decline') =>
    start(async () => {
      setError(null);
      const r = await postOfferAction(
        order.number,
        token,
        action,
        action === 'add' && pick
          ? { variantId: pick.variantId, quantity: pick.quantity }
          : undefined,
      );
      if ('error' in r) return setError(r.error);
      setOrder(r.order);
    });

  const added = order.items.find((i) => i.postPurchase);
  const first = order.customerName.trim().split(/\s+/)[0] ?? order.customerName;
  const payment = PAYMENT_METHOD_LABELS[order.paymentMethod] ?? order.paymentMethod;

  return (
    // .ty-page: the thank-you page shows the store header and footer, without the cart tab
    <div className="dco ty-page">
      <div className="container thanks">
        <div className="ok" aria-hidden="true">
          ✓
        </div>
        <h1>Thank you, {first}!</h1>
        <p className="ty-lead">
          Your order <b>#{order.number}</b> has been placed. Our team will call <b>{order.phone}</b>{' '}
          to confirm it before dispatch.
        </p>

        <div
          ref={boxRef}
          className={`ty-offer${phase === 'wait' ? ' pu-wait' : ''}${phase === 'open' ? ' pu-wait pu-open' : ''}`}
          style={height !== undefined ? { height } : undefined}
        >
          {added && order.postOfferOpen ? (
            <div className="post-up done bn">
              <span className="pu-ok">{CHECK}</span>
              <div>
                <b>{added.name} আপনার অর্ডারে যোগ হয়েছে</b>
                <small>একই পার্সেলে পাঠানো হবে — কনফার্মেশন কলেও চাইলে বাদ দিতে পারবেন</small>
              </div>
              <button
                type="button"
                className="pu-undo"
                disabled={pending}
                onClick={() => act('undo')}
              >
                ভুল করে যোগ হয়েছে? সরিয়ে দিন
              </button>
            </div>
          ) : offer && order.postOfferOpen ? (
            <div className={`post-up pu-a pu-b pu-ants bn${leaving ? ' pu-out' : ''}`}>
              <svg className="bump-ants" aria-hidden="true">
                <rect x="1" y="1" rx="13" ry="13" />
              </svg>
              <span className="pu-ptag">শুধু আপনার জন্য</span>
              <div className="pu-body">
                <div className="pu-img">
                  {pick?.image ? <img src={pick.image} alt={offer.name} /> : null}
                </div>
                <div className="pu-info">
                  {pick?.badge ? <span className="pu-tag">{pick.badge}</span> : null}
                  <b>
                    {offer.name}
                    {pick?.title ? ` (${pick.title})` : ''}
                  </b>
                  <div className="pu-price">
                    {pick!.compareAt > pick!.total ? <s>{tk(pick!.compareAt)}</s> : null}
                    <strong>{tk(pick!.total)}</strong>
                    {pick!.quantity > 1 ? <small>{pick!.quantity} পিস</small> : null}
                  </div>
                  {offer.blurb ? <p className="pu-desc">{offer.blurb}</p> : null}
                </div>
              </div>
              {offer.variants.length > 1 ? (
                <div className="pu-opts" role="radiogroup" aria-label="Option">
                  {offer.variants.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      role="radio"
                      aria-checked={pick?.variantId === v.id}
                      className={pick?.variantId === v.id ? 'on' : undefined}
                      disabled={pending}
                      onClick={() => {
                        setVariantId(v.id);
                        if (quantity > v.stock) setQuantity(1);
                      }}
                    >
                      {v.title}
                    </button>
                  ))}
                </div>
              ) : null}
              {offer.packs.length ? (
                <div className="pu-opts pu-packs" role="radiogroup" aria-label="Pack">
                  {[{ quantity: 1, title: offer.singleTitle || '১ পিস' }, ...offer.packs].map(
                    (p) => {
                      const price = pickOf(offer, pick?.variantId ?? null, p.quantity).total;
                      return (
                        <button
                          key={p.quantity}
                          type="button"
                          role="radio"
                          aria-checked={pick?.quantity === p.quantity}
                          className={pick?.quantity === p.quantity ? 'on' : undefined}
                          disabled={pending || p.quantity > shelf}
                          onClick={() => setQuantity(p.quantity)}
                        >
                          {p.title || `${p.quantity} পিস`}
                          <small>{tk(price)}</small>
                        </button>
                      );
                    },
                  )}
                </div>
              ) : null}
              <div className="pu-decide yes-first">
                <button
                  type="button"
                  className="dco-btn pu-yes"
                  disabled={pending}
                  onClick={() => act('add')}
                >
                  {CHECK}অর্ডারে যোগ করুন
                </button>
                <button
                  type="button"
                  className="pu-no2"
                  disabled={pending}
                  onClick={() => {
                    setLeaving(true);
                    window.setTimeout(() => act('decline'), 200);
                  }}
                >
                  {X_ICON}না, ধন্যবাদ
                </button>
              </div>
            </div>
          ) : null}
          {error ? (
            <p className="dco-err" role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <div className="panel">
          <div className="kv">
            <span>Payment</span>
            <b>
              {payment}
              {order.paymentStatus === 'paid' && order.advance
                ? ` · Paid ${tk(order.advance)}`
                : ''}
            </b>
          </div>
          <div className="kv">
            <span>Deliver to</span>
            <b className="ty-addr">{deliverTo(order)}</b>
          </div>
          <div className="sum-items ty-items">
            {order.items.map((i, k) => (
              <div key={`${i.productId}-${k}`} className="si">
                <div className="im">
                  {i.image ? <img src={i.image} alt="" /> : <span className="ph" />}
                  <b>{i.quantity}</b>
                </div>
                <div className="t">
                  {i.name}
                  <small>
                    {[
                      i.postPurchase ? 'Special offer' : null,
                      i.variantTitle,
                      // the bundle's own name already says the pieces
                      i.bundleTitle || (i.quantity > 1 ? `× ${i.quantity}` : null),
                    ]
                      .filter(Boolean)
                      .join(' · ') || '1 Pc'}
                  </small>
                </div>
                <div className="p">{tk(i.lineTotal)}</div>
              </div>
            ))}
          </div>
          <div className="totals">
            <div>
              <span>Subtotal</span>
              <span>{tk(order.subtotal)}</span>
            </div>
            {order.discount ? (
              <div className="disc">
                <span>Discount</span>
                <span>-{tk(order.discount)}</span>
              </div>
            ) : null}
            <div>
              <span>Delivery charge</span>
              <span>{order.shippingFee ? tk(order.shippingFee) : 'Free'}</span>
            </div>
            <div className="grand">
              <span>Total</span>
              <span>{tk(order.total)}</span>
            </div>
            {order.paymentStatus === 'paid' && order.advance && order.advance < order.total ? (
              <div>
                <span>Pay on delivery</span>
                <span>{tk(order.total - order.advance)}</span>
              </div>
            ) : null}
          </div>
        </div>

        <p className="ty-actions">
          <Link className="dco-btn ty-continue" href="/collections">
            Continue shopping
          </Link>
        </p>
        {children}
      </div>
    </div>
  );
}
