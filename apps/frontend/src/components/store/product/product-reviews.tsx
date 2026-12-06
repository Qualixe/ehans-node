'use client';

import {
  type ProductReviewsPage,
  type PublicReview,
  REVIEW_LIMITS,
  REVIEW_RATING_WORDS,
  REVIEW_SORT_LABELS,
  REVIEW_SORTS,
  type ReviewSort,
} from '@ehans/shared';
import { useEffect, useRef, useState, useTransition } from 'react';
import { loadReviews, submitReview } from '@/lib/review-actions';

const STAR =
  'M10 1.5 12.47 6.5 18 7.3 14 11.2 14.94 16.7 10 14 5.06 16.7 6 11.2 2 7.3 7.53 6.5 10 1.5Z';

/** Stars filled to `value` (halves rounded to the nearest half star). */
function Stars({ value, size = 16 }: { value: number; size?: number }) {
  const rounded = Math.round(value * 2) / 2;
  return (
    <span className="ehans-rv-stars" aria-label={`${value} out of 5 stars`}>
      {Array.from({ length: 5 }, (_, i) => {
        const fill = rounded >= i + 1 ? 1 : rounded >= i + 0.5 ? 0.5 : 0;
        return (
          <svg key={i} width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
            <defs>
              <linearGradient id={`rv-half-${i}`}>
                <stop offset="50%" stopColor="currentColor" />
                <stop offset="50%" stopColor="transparent" />
              </linearGradient>
            </defs>
            <path
              d={STAR}
              fill={fill === 1 ? 'currentColor' : fill === 0.5 ? `url(#rv-half-${i})` : 'none'}
              stroke="currentColor"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
          </svg>
        );
      })}
    </span>
  );
}

const dateOf = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Dhaka',
  });

function ReviewCard({ r }: { r: PublicReview }) {
  return (
    <article className="ehans-rv-item">
      <div className="ehans-rv-item-head">
        <Stars value={r.rating} />
        <time dateTime={r.createdAt}>{dateOf(r.createdAt)}</time>
      </div>
      <div className="ehans-rv-author">
        <span className="ehans-rv-avatar" aria-hidden="true">
          {r.name.trim().charAt(0).toUpperCase()}
        </span>
        <b>{r.name}</b>
      </div>
      {r.title ? <h4 className="ehans-rv-item-title">{r.title}</h4> : null}
      <p className="ehans-rv-item-body">{r.body}</p>
    </article>
  );
}

/**
 * Product page "Ratings & Reviews", Shopify style: average + star breakdown, sortable approved
 * reviews with "Show more", and a step-by-step "Write a review" popup (saved for approval).
 */
export function ProductReviews({
  slug,
  productName,
  productImage,
  initial,
}: {
  slug: string;
  productName: string;
  productImage: string | null;
  initial: ProductReviewsPage | null;
}) {
  const empty: ProductReviewsPage = {
    summary: { average: 0, count: 0, breakdown: [0, 0, 0, 0, 0] },
    items: [],
    page: 1,
    totalPages: 1,
  };
  const [data, setData] = useState<ProductReviewsPage>(initial ?? empty);
  const [sort, setSort] = useState<ReviewSort>('recent');
  const [open, setOpen] = useState(false);
  const [loading, startLoading] = useTransition();
  const { summary } = data;

  const fetchPage = (nextSort: ReviewSort, page: number) =>
    startLoading(async () => {
      const res = await loadReviews(slug, nextSort, page);
      if (!res) return;
      setData((d) => (page === 1 ? res : { ...res, items: [...d.items, ...res.items] }));
    });

  return (
    <section className="review-tab-section ehans-rv" id="product-review">
      <div className="container">
        <h2 className="review-tab-section-title">Ratings &amp; Reviews</h2>

        <div className="ehans-rv-summary">
          <div className="ehans-rv-score">
            <p className="review-summary-score">{summary.average.toFixed(1)}</p>
            <div>
              <Stars value={summary.average} size={18} />
              <p className="review-summary-meta-text">
                Based on{' '}
                <strong>
                  {summary.count} review{summary.count === 1 ? '' : 's'}
                </strong>
              </p>
            </div>
          </div>
          <ul className="ehans-rv-bars" aria-label="Rating breakdown">
            {summary.breakdown.map((n, i) => {
              const pct = summary.count ? Math.round((n / summary.count) * 100) : 0;
              return (
                <li key={i}>
                  <Stars value={5 - i} size={13} />
                  <span className="ehans-rv-bar">
                    <i style={{ width: `${pct}%` }} />
                  </span>
                  <span className="ehans-rv-bar-n">{n}</span>
                </li>
              );
            })}
          </ul>
          <div className="review-summary-btn">
            <button type="button" className="btn" onClick={() => setOpen(true)}>
              Write a review
            </button>
          </div>
        </div>

        {summary.count ? (
          <>
            <div className="ehans-rv-toolbar">
              <span>
                {summary.count} review{summary.count === 1 ? '' : 's'}
              </span>
              <label>
                <span className="sr-only">Sort reviews</span>
                <select
                  value={sort}
                  onChange={(e) => {
                    const s = e.target.value as ReviewSort;
                    setSort(s);
                    fetchPage(s, 1);
                  }}
                >
                  {REVIEW_SORTS.map((s) => (
                    <option key={s} value={s}>
                      {REVIEW_SORT_LABELS[s]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className={`ehans-rv-list${loading ? ' loading' : ''}`}>
              {data.items.map((r) => (
                <ReviewCard key={r.id} r={r} />
              ))}
            </div>
            {data.page < data.totalPages ? (
              <div className="review-all-link-wrap">
                <button
                  type="button"
                  className="review-all-link"
                  disabled={loading}
                  onClick={() => fetchPage(sort, data.page + 1)}
                >
                  {loading ? 'Loading…' : 'Show more reviews'} <span>›</span>
                </button>
              </div>
            ) : null}
          </>
        ) : (
          <div className="ehans-rv-empty">
            <p>No reviews yet.</p>
            <button type="button" className="review-all-link" onClick={() => setOpen(true)}>
              Be the first to write a review <span>›</span>
            </button>
          </div>
        )}
      </div>
      {open ? (
        <WriteReview
          slug={slug}
          productName={productName}
          productImage={productImage}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </section>
  );
}

type Step = 'rating' | 'review' | 'about' | 'done';
const STEPS: Step[] = ['rating', 'review', 'about'];

/** Shopify's review popup: rate → tell us more → about you → thank you. */
function WriteReview({
  slug,
  productName,
  productImage,
  onClose,
}: {
  slug: string;
  productName: string;
  productImage: string | null;
  onClose: () => void;
}) {
  const [step, setStep] = useState<Step>('rating');
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [sending, startSending] = useTransition();
  const card = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  useEffect(() => {
    card.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
  }, [step]);

  const shown = hover || rating;
  const index = STEPS.indexOf(step);

  const next = () => {
    setErrors([]);
    if (step === 'review') {
      if (body.trim().length < 3) return setErrors(['Please write your review.']);
      setStep('about');
    }
  };

  const send = () => {
    if (name.trim().length < 2) return setErrors(['Please enter your name.']);
    setErrors([]);
    startSending(async () => {
      const res = await submitReview(slug, {
        rating,
        title: title.trim() || null,
        body: body.trim(),
        name: name.trim(),
        email: email.trim() || null,
      });
      if (res.ok) setStep('done');
      else setErrors(res.errors);
    });
  };

  return (
    <div className="ehans-rv-modal" role="dialog" aria-modal="true" aria-label="Write a review">
      <button type="button" className="ehans-rv-backdrop" aria-label="Close" onClick={onClose} />
      <div className="ehans-rv-card" ref={card}>
        <div className="ehans-rv-card-head">
          {step !== 'done' ? (
            <div className="ehans-rv-progress" aria-hidden="true">
              {STEPS.map((s, i) => (
                <i key={s} className={i <= index ? 'on' : ''} />
              ))}
            </div>
          ) : (
            <span />
          )}
          <button type="button" className="ehans-rv-x" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </div>

        {step === 'rating' ? (
          <div className="ehans-rv-step">
            {productImage ? <img className="ehans-rv-thumb" src={productImage} alt="" /> : null}
            <h3>How would you rate this item?</h3>
            <p className="ehans-rv-product">{productName}</p>
            <div className="ehans-rv-pick" onMouseLeave={() => setHover(0)}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  data-autofocus={n === 1 ? '' : undefined}
                  className={n <= shown ? 'on' : ''}
                  aria-label={`${n} star${n === 1 ? '' : 's'}: ${REVIEW_RATING_WORDS[n - 1]}`}
                  onMouseEnter={() => setHover(n)}
                  onFocus={() => setHover(n)}
                  onBlur={() => setHover(0)}
                  onClick={() => {
                    setRating(n);
                    setStep('review');
                  }}
                >
                  <svg viewBox="0 0 20 20" aria-hidden="true">
                    <path d={STAR} strokeWidth="1.2" strokeLinejoin="round" />
                  </svg>
                </button>
              ))}
            </div>
            <p className="ehans-rv-word">{shown ? REVIEW_RATING_WORDS[shown - 1] : ' '}</p>
          </div>
        ) : null}

        {step === 'review' ? (
          <div className="ehans-rv-step">
            <h3>Tell us more!</h3>
            <div className="ehans-rv-chosen">
              <Stars value={rating} size={20} />
              <button type="button" onClick={() => setStep('rating')}>
                Change
              </button>
            </div>
            <label className="ehans-rv-field">
              <span>Review</span>
              <textarea
                data-autofocus=""
                rows={5}
                maxLength={REVIEW_LIMITS.body}
                placeholder="Share your experience with this product"
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
            </label>
            <label className="ehans-rv-field">
              <span>
                Title <small>(optional)</small>
              </span>
              <input
                maxLength={REVIEW_LIMITS.title}
                placeholder="Give your review a title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
          </div>
        ) : null}

        {step === 'about' ? (
          <form
            id="ehans-rv-about"
            className="ehans-rv-step"
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <h3>About you</h3>
            <label className="ehans-rv-field">
              <span>Name</span>
              <input
                data-autofocus=""
                maxLength={REVIEW_LIMITS.name}
                autoComplete="name"
                placeholder="Your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <small>Shown with your review.</small>
            </label>
            <label className="ehans-rv-field">
              <span>
                Email <small>(optional)</small>
              </span>
              <input
                type="email"
                maxLength={REVIEW_LIMITS.email}
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <small>Never shown. Only used if we need to contact you.</small>
            </label>
            <p className="ehans-rv-note">
              Your review is shown on this page once our team has checked it.
            </p>
          </form>
        ) : null}

        {step === 'done' ? (
          <div className="ehans-rv-step ehans-rv-done">
            <span className="ehans-rv-tick" aria-hidden="true">
              ✓
            </span>
            <h3>Thank you for your review!</h3>
            <p>It will appear on the product page once our team has checked it.</p>
          </div>
        ) : null}

        {errors.length ? (
          <ul className="ehans-rv-errors" role="alert">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        ) : null}

        <div className="ehans-rv-actions">
          {step === 'review' || step === 'about' ? (
            <button
              type="button"
              className="ehans-rv-back"
              onClick={() => {
                setErrors([]);
                setStep(step === 'about' ? 'review' : 'rating');
              }}
            >
              Back
            </button>
          ) : (
            <span />
          )}
          {step === 'review' ? (
            <button type="button" className="btn ehans-rv-next" onClick={next}>
              Next
            </button>
          ) : step === 'about' ? (
            <button
              type="submit"
              form="ehans-rv-about"
              className="btn ehans-rv-next"
              disabled={sending}
            >
              {sending ? 'Sending…' : 'Submit review'}
            </button>
          ) : step === 'done' ? (
            <button type="button" className="btn ehans-rv-next" onClick={onClose}>
              Continue shopping
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
