'use client';

import {
  type OrderConfirmation,
  PAYMENT_METHOD_LABELS,
  POST_PURCHASE_DISCOUNT_PERCENT,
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

/** "Deliver to": the address, plus the district unless the customer already wrote it. */
const deliverTo = (o: OrderConfirmation) =>
  o.city && !o.address.toLowerCase().includes(o.city.toLowerCase())
    ? `${o.address}, ${o.city}`
    : o.address;

/**
 * Thank-you page (client's storefront demo pageThanks): the order, a one-time offer at
 * POST_PURCHASE_DISCOUNT_PERCENT off for the same parcel (with a confirm pop-up and an undo),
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
  const [confirming, setConfirming] = useState(false);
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

  const act = (action: 'add' | 'undo' | 'decline') =>
    start(async () => {
      setError(null);
      const r = await postOfferAction(order.number, token, action);
      if ('error' in r) return setError(r.error);
      setOrder(r.order);
    });

  const offer = order.postOffer;
  const added = order.items.find((i) => i.postPurchase);
  const first = order.customerName.trim().split(/\s+/)[0] ?? order.customerName;
  const payment = PAYMENT_METHOD_LABELS[order.paymentMethod] ?? order.paymentMethod;

  return (
    // .ty-page: the thank-you page shows without the store header, footer and cart tab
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
                  {offer.image ? <img src={offer.image} alt={offer.name} /> : null}
                </div>
                <div className="pu-info">
                  <span className="pu-tag">আপনার জন্য {POST_PURCHASE_DISCOUNT_PERCENT}% ছাড়ে</span>
                  <b>
                    {offer.name}
                    {offer.variantTitle ? ` (${offer.variantTitle})` : ''}
                  </b>
                  <div className="pu-price">
                    <s>{tk(offer.compareAt)}</s>
                    <strong>{tk(offer.price)}</strong>
                  </div>
                  {offer.blurb ? <p className="pu-desc">{offer.blurb}</p> : null}
                </div>
              </div>
              <div className="pu-decide yes-first">
                <button
                  type="button"
                  className="dco-btn pu-yes"
                  disabled={pending}
                  onClick={() => setConfirming(true)}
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
                      i.quantity > 1 ? `× ${i.quantity}` : null,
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

      {confirming && offer ? (
        <ConfirmAdd
          order={order}
          onClose={() => setConfirming(false)}
          onYes={() => {
            setConfirming(false);
            act('add');
          }}
        />
      ) : null}
    </div>
  );
}

/** Step 2 of adding the offer: what it does to the total, so nobody adds it by accident. */
function ConfirmAdd({
  order,
  onClose,
  onYes,
}: {
  order: OrderConfirmation;
  onClose: () => void;
  onYes: () => void;
}) {
  const offer = order.postOffer!;
  const noRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    noRef.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', esc);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', esc);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  return (
    <div
      className="dco-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pu-m-title"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="pu-modal bn">
        <div className="pu-m-img">
          {offer.image ? <img src={offer.image} alt={offer.name} /> : null}
        </div>
        <h3 id="pu-m-title">আপনি এটা অর্ডারে যোগ করতে যাচ্ছেন</h3>
        <p className="pu-m-name">{offer.name}</p>
        <div className="pu-price pu-m-price">
          <s>{tk(offer.compareAt)}</s>
          <strong>{tk(offer.price)}</strong>
        </div>
        <div className="pu-cmp">
          <div className="r">
            <span>এখন আপনার মোট (ক্যাশ অন ডেলিভারি)</span>
            <b>{tk(order.total)}</b>
          </div>
          <div className="r add">
            <span>+ এই পণ্য</span>
            <b>+{tk(offer.price)}</b>
          </div>
          <div className="r new">
            <span>নতুন মোট — পণ্য হাতে পেয়ে দিবেন</span>
            <b>{tk(order.total + offer.price)}</b>
          </div>
        </div>
        <div className="pu-decide">
          <button type="button" className="dco-btn pu-sure" onClick={onYes}>
            {CHECK} হ্যাঁ, যোগ করুন
          </button>
          <button type="button" className="pu-no2" ref={noRef} onClick={onClose}>
            না, যোগ করব না
          </button>
        </div>
      </div>
    </div>
  );
}
