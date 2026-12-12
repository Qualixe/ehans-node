'use client';

import {
  type AdminBlogPost,
  BLOG_CATEGORIES,
  BLOG_CATEGORY_KEYS,
  BLOG_LIMITS,
} from '@ehans/shared';
import Link from 'next/link';
import { useActionState, useRef, useState } from 'react';
import {
  type BlogFormState,
  copyBlogImage,
  uploadBlogImage,
} from '@/app/admin/(panel)/blog/actions';
import { submitKeepingValues } from '@/lib/admin/submit-keeping-values';
import { FormErrors } from './feedback';
import { AdminIcon } from './icon';
import type { LandingProductChoice as ProductChoice } from '@ehans/shared';
import { RichTextEditor } from './rich-text-editor';

const slugify = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);

/** Content → Blog posts: write / edit an article. */
export function BlogForm({
  post,
  products,
  action,
  readOnly,
}: {
  post: AdminBlogPost | null;
  products: ProductChoice[];
  action: (prev: BlogFormState, form: FormData) => Promise<BlogFormState>;
  readOnly: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [body, setBody] = useState(post?.bodyHtml ?? '');
  const [highlights, setHighlights] = useState<string[]>(post?.highlights ?? []);
  const slugRef = useRef<HTMLInputElement>(null);
  const [slugTouched, setSlugTouched] = useState(Boolean(post));
  const [preview, setPreview] = useState<string | null>(null);
  const [removeCover, setRemoveCover] = useState(false);
  const cover = preview ?? (removeCover ? null : post?.coverImage) ?? null;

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
        <fieldset disabled={readOnly || pending} className="contents">
          <div className="space-y-6 xl:col-span-8">
            <section className="admin-card space-y-4 p-6">
              <div>
                <label htmlFor="title" className="admin-label">
                  Title *
                </label>
                <input
                  id="title"
                  name="title"
                  defaultValue={post?.title}
                  required
                  maxLength={200}
                  className="admin-input text-base font-semibold"
                  onChange={(e) => {
                    if (!slugTouched && slugRef.current)
                      slugRef.current.value = slugify(e.target.value);
                  }}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="slug" className="admin-label">
                    Address *
                  </label>
                  <div className="flex items-center gap-1">
                    <span className="text-sm text-slate-500">/blog/</span>
                    <input
                      ref={slugRef}
                      id="slug"
                      name="slug"
                      defaultValue={post?.slug}
                      required
                      maxLength={120}
                      pattern="[a-z0-9]+(-[a-z0-9]+)*"
                      title="Small letters, numbers and dashes"
                      className="admin-input font-mono text-xs"
                      onChange={(e) => setSlugTouched(e.target.value !== '')}
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="category" className="admin-label">
                    Category *
                  </label>
                  <select
                    id="category"
                    name="category"
                    defaultValue={post?.category ?? 'kitchen'}
                    className="admin-input"
                  >
                    {BLOG_CATEGORY_KEYS.map((k) => (
                      <option key={k} value={k}>
                        {BLOG_CATEGORIES[k]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="excerpt" className="admin-label">
                  Summary *
                </label>
                <textarea
                  id="excerpt"
                  name="excerpt"
                  rows={3}
                  defaultValue={post?.excerpt}
                  required
                  minLength={10}
                  maxLength={400}
                  className="admin-input"
                />
                <p className="mt-1 text-xs text-slate-500">
                  Shown on the blog page and when shared.
                </p>
              </div>
            </section>

            <section className="admin-card space-y-3 p-6">
              <h2 id="blog-body-label" className="font-bold text-fg">
                Article *
              </h2>
              <p className="text-xs text-slate-500">
                Each “Heading” becomes an entry of the article&rsquo;s “In this article” list.
                “Image” places a picture where the cursor is (or paste / drop one in); “Product”
                places a product card with its picture, price and an Order button. To make a link,
                select the words, then press “Link”.
              </p>
              <RichTextEditor
                value={body}
                onChange={setBody}
                labelId="blog-body-label"
                disabled={readOnly}
                media={{ products, upload: uploadBlogImage, copy: copyBlogImage }}
                placeholder="Write the article…"
              />
            </section>
          </div>

          <div className="space-y-6 xl:col-span-4">
            <section className="admin-card space-y-4 p-6">
              <h2 className="font-bold text-fg">Publishing</h2>
              <label className="flex items-center justify-between gap-3 text-sm text-slate-200">
                Published (off = draft)
                <input
                  type="checkbox"
                  name="published"
                  value="1"
                  defaultChecked={post?.published ?? false}
                  className="size-5 accent-blue-600"
                />
              </label>
              <label className="flex items-center justify-between gap-3 text-sm text-slate-200">
                Featured at the top of the blog
                <input
                  type="checkbox"
                  name="isFeatured"
                  value="1"
                  defaultChecked={post?.isFeatured ?? false}
                  className="size-5 accent-blue-600"
                />
              </label>
              {post?.publishedAt ? (
                <p className="text-xs text-slate-500">
                  Published{' '}
                  {new Date(post.publishedAt).toLocaleDateString('en-GB', {
                    timeZone: 'Asia/Dhaka',
                  })}
                </p>
              ) : null}
            </section>

            <section className="admin-card space-y-4 p-6">
              <h2 className="font-bold text-fg">Cover image</h2>
              {cover ? (
                <img
                  src={cover}
                  alt=""
                  className="aspect-video w-full rounded-xl object-cover ring-1 ring-ink-600"
                />
              ) : null}
              <input
                type="file"
                name="coverImage"
                accept="image/jpeg,image/png,image/webp"
                className="admin-input file:mr-3 file:rounded-md file:border-0 file:bg-ink-700 file:px-3 file:py-1 file:text-slate-200"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  setPreview(file ? URL.createObjectURL(file) : null);
                  if (file) setRemoveCover(false);
                }}
              />
              {post?.coverImage && !preview ? (
                <label className="flex items-center gap-2 text-sm text-slate-300">
                  <input
                    type="checkbox"
                    name="removeCover"
                    value="1"
                    checked={removeCover}
                    onChange={(e) => setRemoveCover(e.target.checked)}
                    className="size-4 accent-blue-600"
                  />
                  Remove the cover
                </label>
              ) : null}
            </section>

            <section className="admin-card space-y-4 p-6">
              <h2 className="font-bold text-fg">Shop link</h2>
              <div>
                <label htmlFor="productId" className="admin-label">
                  Used in this article
                </label>
                <select
                  id="productId"
                  name="productId"
                  defaultValue={post?.productId ?? ''}
                  className="admin-input"
                >
                  <option value="">— No product —</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                      {p.isActive ? '' : ' (hidden in the shop)'}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <p className="admin-label">Featured points</p>
                <div className="space-y-2">
                  {highlights.map((h, i) => (
                    <div key={i} className="flex gap-2">
                      <input
                        value={h}
                        maxLength={BLOG_LIMITS.highlight}
                        onChange={(e) =>
                          setHighlights((list) =>
                            list.map((x, j) => (j === i ? e.target.value : x)),
                          )
                        }
                        className="admin-input"
                        aria-label={`Point ${i + 1}`}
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
                {highlights.length < BLOG_LIMITS.highlights ? (
                  <button
                    type="button"
                    className="admin-btn-secondary mt-2 text-xs"
                    onClick={() => setHighlights((list) => [...list, ''])}
                  >
                    <AdminIcon name="plus" className="size-4" /> Add point
                  </button>
                ) : null}
                <p className="mt-1 text-xs text-slate-500">
                  Shown when this is the featured article.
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
                  {pending ? 'Saving…' : post ? 'Save article' : 'Create article'}
                </button>
              )}
              <Link href="/admin/blog" className="admin-btn-secondary">
                {readOnly ? 'Back' : 'Cancel'}
              </Link>
            </div>
          </div>
        </fieldset>
      </form>
    </>
  );
}
