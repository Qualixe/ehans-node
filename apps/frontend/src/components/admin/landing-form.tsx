'use client';

import { type AdminLandingPage, LANDING_LIMITS, type LandingFaq } from '@ehans/shared';
import Link from 'next/link';
import { useActionState, useRef, useState } from 'react';
import type { LandingFormState } from '@/app/admin/(panel)/landing-pages/actions';
import { FormErrors } from './feedback';
import { submitKeepingValues } from '@/lib/admin/submit-keeping-values';
import { AdminIcon } from './icon';
import { RichTextEditor } from './rich-text-editor';

export interface ProductChoice {
  id: string;
  name: string;
  slug: string;
  image: string | null;
  isActive: boolean;
}

const slugify = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

const DEFAULT_CTA = 'এখনই অর্ডার করুন';

/** Landing Pages → create / edit. */
export function LandingForm({
  page,
  products,
  action,
  readOnly,
}: {
  page: AdminLandingPage | null;
  products: ProductChoice[];
  action: (prev: LandingFormState, form: FormData) => Promise<LandingFormState>;
  readOnly: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const slugRef = useRef<HTMLInputElement>(null);
  const [slugTouched, setSlugTouched] = useState(Boolean(page));
  const [productId, setProductId] = useState(page?.productId ?? '');
  const [body, setBody] = useState(page?.bodyHtml ?? '');
  const [highlights, setHighlights] = useState<string[]>(
    page?.highlights.length ? page.highlights : [''],
  );
  const [faqs, setFaqs] = useState<LandingFaq[]>(page?.faqs ?? []);
  const [preview, setPreview] = useState<string | null>(null);
  const [removeHero, setRemoveHero] = useState(false);
  const chosen = products.find((p) => p.id === productId);
  const heroShown = preview ?? (removeHero ? null : page?.heroImage) ?? null;

  return (
    <>
      <FormErrors errors={state.errors} />
      <form
        action={formAction}
        onSubmit={submitKeepingValues(formAction)}
        className="grid gap-6 xl:grid-cols-12"
      >
        <input type="hidden" name="bodyHtml" value={body} />
        <input
          type="hidden"
          name="highlights"
          value={JSON.stringify(highlights.map((h) => h.trim()).filter(Boolean))}
        />
        <input
          type="hidden"
          name="faqs"
          value={JSON.stringify(faqs.filter((f) => f.question.trim() || f.answer.trim()))}
        />
        <fieldset disabled={readOnly || pending} className="contents">
          <div className="space-y-6 xl:col-span-8">
            <section className="admin-card space-y-4 p-6">
              <h2 className="font-bold text-fg">Page</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="title" className="admin-label">
                    Page title *
                  </label>
                  <input
                    id="title"
                    name="title"
                    defaultValue={page?.title}
                    required
                    maxLength={120}
                    className="admin-input"
                    placeholder="Fridge cover — Eid ad"
                    onChange={(e) => {
                      if (!slugTouched && slugRef.current)
                        slugRef.current.value = slugify(e.target.value);
                    }}
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    Shown in the browser tab and in this list.
                  </p>
                </div>
                <div>
                  <label htmlFor="slug" className="admin-label">
                    Address *
                  </label>
                  <div className="flex items-center gap-1">
                    <span className="text-sm text-slate-500">/lp/</span>
                    <input
                      ref={slugRef}
                      id="slug"
                      name="slug"
                      defaultValue={page?.slug}
                      required
                      maxLength={80}
                      pattern="[a-z0-9]+(-[a-z0-9]+)*"
                      title="Small letters, numbers and dashes"
                      className="admin-input font-mono text-xs"
                      placeholder="fridge-cover-eid"
                      onChange={(e) => setSlugTouched(e.target.value !== '')}
                    />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    The link you put in the ad. Changing it breaks old links.
                  </p>
                </div>
              </div>
              <div>
                <label htmlFor="productId" className="admin-label">
                  Product *
                </label>
                <select
                  id="productId"
                  name="productId"
                  required
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  className="admin-input"
                >
                  <option value="">Choose the product to sell…</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                      {p.isActive ? '' : ' (hidden in the shop)'}
                    </option>
                  ))}
                </select>
                {chosen && !chosen.isActive ? (
                  <p className="mt-1 text-xs text-amber-400">
                    This product is switched off, so the page shows “not found” until it is on
                    again.
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-slate-500">
                    Price, options, Bundle &amp; Save and stock come from the product.
                  </p>
                )}
              </div>
            </section>

            <section className="admin-card space-y-4 p-6">
              <h2 className="font-bold text-fg">Top of the page</h2>
              <div>
                <label htmlFor="headline" className="admin-label">
                  Headline *
                </label>
                <input
                  id="headline"
                  name="headline"
                  defaultValue={page?.headline}
                  required
                  maxLength={200}
                  className="admin-input text-base font-semibold"
                  placeholder="ফ্রিজকে রাখুন ধুলোমুক্ত ও নতুনের মতো"
                />
              </div>
              <div>
                <label htmlFor="subheadline" className="admin-label">
                  Subheadline
                </label>
                <textarea
                  id="subheadline"
                  name="subheadline"
                  rows={2}
                  defaultValue={page?.subheadline ?? ''}
                  maxLength={400}
                  className="admin-input"
                />
              </div>
              <div>
                <p className="admin-label">Highlights (checklist under the price)</p>
                <div className="space-y-2">
                  {highlights.map((h, i) => (
                    <div key={i} className="flex gap-2">
                      <input
                        value={h}
                        maxLength={LANDING_LIMITS.highlight}
                        onChange={(e) =>
                          setHighlights((list) =>
                            list.map((x, j) => (j === i ? e.target.value : x)),
                          )
                        }
                        className="admin-input"
                        placeholder="Waterproof, washable fabric"
                        aria-label={`Highlight ${i + 1}`}
                      />
                      <button
                        type="button"
                        className="admin-btn-secondary px-2"
                        title="Remove"
                        onClick={() => setHighlights((list) => list.filter((_, j) => j !== i))}
                      >
                        <AdminIcon name="x" className="size-4" />
                      </button>
                    </div>
                  ))}
                </div>
                {highlights.length < LANDING_LIMITS.highlights ? (
                  <button
                    type="button"
                    className="admin-btn-secondary mt-2 text-xs"
                    onClick={() => setHighlights((list) => [...list, ''])}
                  >
                    <AdminIcon name="plus" className="size-4" /> Add highlight
                  </button>
                ) : null}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="ctaText" className="admin-label">
                    Order button text *
                  </label>
                  <input
                    id="ctaText"
                    name="ctaText"
                    defaultValue={page?.ctaText ?? DEFAULT_CTA}
                    required
                    maxLength={60}
                    className="admin-input"
                  />
                </div>
              </div>
            </section>

            <section className="admin-card space-y-3 p-6">
              <h2 id="lp-body-label" className="font-bold text-fg">
                Details section
              </h2>
              <p className="text-xs text-slate-500">
                Shown under the product&rsquo;s offer box: why buy it, how to use it, photos.
              </p>
              <RichTextEditor
                value={body}
                onChange={setBody}
                labelId="lp-body-label"
                disabled={readOnly}
              />
            </section>

            <section className="admin-card space-y-4 p-6">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-bold text-fg">FAQs</h2>
                {faqs.length < LANDING_LIMITS.faqs ? (
                  <button
                    type="button"
                    className="admin-btn-secondary text-xs"
                    onClick={() => setFaqs((list) => [...list, { question: '', answer: '' }])}
                  >
                    <AdminIcon name="plus" className="size-4" /> Add question
                  </button>
                ) : null}
              </div>
              {faqs.length ? (
                faqs.map((f, i) => (
                  <div key={i} className="space-y-2 rounded-xl p-4 ring-1 ring-ink-600">
                    <div className="flex gap-2">
                      <input
                        value={f.question}
                        maxLength={LANDING_LIMITS.question}
                        onChange={(e) =>
                          setFaqs((list) =>
                            list.map((x, j) => (j === i ? { ...x, question: e.target.value } : x)),
                          )
                        }
                        className="admin-input font-semibold"
                        placeholder="ডেলিভারি কতদিনে পাবো?"
                        aria-label={`Question ${i + 1}`}
                      />
                      <button
                        type="button"
                        className="admin-btn-secondary px-2"
                        title="Remove"
                        onClick={() => setFaqs((list) => list.filter((_, j) => j !== i))}
                      >
                        <AdminIcon name="x" className="size-4" />
                      </button>
                    </div>
                    <textarea
                      value={f.answer}
                      rows={2}
                      maxLength={LANDING_LIMITS.answer}
                      onChange={(e) =>
                        setFaqs((list) =>
                          list.map((x, j) => (j === i ? { ...x, answer: e.target.value } : x)),
                        )
                      }
                      className="admin-input"
                      placeholder="ঢাকার ভিতরে ১-২ দিন, বাইরে ২-৩ দিন।"
                      aria-label={`Answer ${i + 1}`}
                    />
                  </div>
                ))
              ) : (
                <p className="text-sm text-slate-500">No questions yet.</p>
              )}
            </section>
          </div>

          <div className="space-y-6 xl:col-span-4">
            <section className="admin-card space-y-4 p-6">
              <h2 className="font-bold text-fg">Main image</h2>
              {heroShown || chosen?.image ? (
                <img
                  src={heroShown ?? chosen!.image!}
                  alt=""
                  className="aspect-square w-full rounded-xl object-cover ring-1 ring-ink-600"
                />
              ) : null}
              <p className="text-xs text-slate-500">
                {heroShown
                  ? 'A photo just for this page.'
                  : 'Using the product’s first photo. Upload one to use a different picture.'}
              </p>
              <input
                type="file"
                name="heroImage"
                accept="image/jpeg,image/png,image/webp"
                className="admin-input file:mr-3 file:rounded-md file:border-0 file:bg-ink-700 file:px-3 file:py-1 file:text-slate-200"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  setPreview(file ? URL.createObjectURL(file) : null);
                  if (file) setRemoveHero(false);
                }}
              />
              {page?.heroImage && !preview ? (
                <label className="flex items-center gap-2 text-sm text-slate-300">
                  <input
                    type="checkbox"
                    name="removeHeroImage"
                    value="1"
                    checked={removeHero}
                    onChange={(e) => setRemoveHero(e.target.checked)}
                    className="size-4 accent-blue-600"
                  />
                  Use the product photo instead
                </label>
              ) : null}
            </section>

            <section className="admin-card space-y-4 p-6">
              <h2 className="font-bold text-fg">Publishing</h2>
              <label className="flex items-center justify-between gap-3 text-sm text-slate-200">
                Page is live
                <input
                  type="checkbox"
                  name="isActive"
                  value="1"
                  defaultChecked={page?.isActive ?? true}
                  className="size-5 accent-blue-600"
                />
              </label>
              <div>
                <label htmlFor="metaDescription" className="admin-label">
                  Link preview text
                </label>
                <textarea
                  id="metaDescription"
                  name="metaDescription"
                  rows={3}
                  defaultValue={page?.metaDescription ?? ''}
                  maxLength={320}
                  className="admin-input"
                />
                <p className="mt-1 text-xs text-slate-500">
                  Shown when the link is shared on Facebook or WhatsApp.
                </p>
              </div>
            </section>

            <div className="flex gap-3">
              {readOnly ? null : (
                <button
                  type="submit"
                  className="admin-btn-primary flex-1 py-2.5"
                  aria-busy={pending}
                >
                  {pending ? 'Saving…' : page ? 'Save page' : 'Create page'}
                </button>
              )}
              <Link href="/admin/landing-pages" className="admin-btn-secondary">
                {readOnly ? 'Back' : 'Cancel'}
              </Link>
            </div>
          </div>
        </fieldset>
      </form>
    </>
  );
}
