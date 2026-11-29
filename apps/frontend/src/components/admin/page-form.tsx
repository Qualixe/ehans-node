'use client';

import { type AdminContentPage, STORE_PLACEHOLDERS } from '@ehans/shared';
import Link from 'next/link';
import { useActionState, useRef, useState } from 'react';
import type { PageFormState } from '@/app/admin/(panel)/pages/actions';
import { submitKeepingValues } from '@/lib/admin/submit-keeping-values';
import { FormErrors } from './feedback';
import { RichTextEditor } from './rich-text-editor';

const slugify = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

/** Content → Pages: add / edit a page. */
export function PageForm({
  page,
  action,
  readOnly,
}: {
  page: AdminContentPage | null;
  action: (prev: PageFormState, form: FormData) => Promise<PageFormState>;
  readOnly: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [body, setBody] = useState(page?.bodyHtml ?? '');
  const slugRef = useRef<HTMLInputElement>(null);
  const [slugTouched, setSlugTouched] = useState(Boolean(page));

  return (
    <>
      <FormErrors errors={state.errors} />
      <form
        action={formAction}
        onSubmit={submitKeepingValues(formAction)}
        className="grid gap-6 xl:grid-cols-12"
      >
        <input type="hidden" name="bodyHtml" value={body} />
        <fieldset disabled={readOnly || pending} className="contents">
          <section className="admin-card space-y-4 p-6 xl:col-span-8">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="title" className="admin-label">
                  Title *
                </label>
                <input
                  id="title"
                  name="title"
                  defaultValue={page?.title}
                  required
                  maxLength={120}
                  className="admin-input"
                  placeholder="Cash on delivery"
                  onChange={(e) => {
                    if (!slugTouched && slugRef.current)
                      slugRef.current.value = slugify(e.target.value);
                  }}
                />
              </div>
              <div>
                <label htmlFor="slug" className="admin-label">
                  Address *
                </label>
                <div className="flex items-center gap-1">
                  <span className="text-sm text-slate-500">/pages/</span>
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
                    onChange={(e) => setSlugTouched(e.target.value !== '')}
                  />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Also the section link on the Policies page (#{page?.slug ?? 'address'}). The menu
                  and footer link to shipping, refund, exchange, privacy and terms.
                </p>
              </div>
            </div>
            <div>
              <p id="page-body-label" className="admin-label">
                Text *
              </p>
              <RichTextEditor
                value={body}
                onChange={setBody}
                labelId="page-body-label"
                disabled={readOnly}
              />
            </div>
          </section>

          <div className="space-y-6 xl:col-span-4">
            <section className="admin-card space-y-3 p-6">
              <h2 className="font-bold text-fg">Store details in the text</h2>
              <p className="text-xs text-slate-400">
                Type these and the page shows the current value from Store settings:
              </p>
              <ul className="space-y-1 text-sm">
                {Object.entries(STORE_PLACEHOLDERS).map(([token, label]) => (
                  <li key={token} className="flex justify-between gap-3">
                    <code className="text-blue-300">{token}</code>
                    <span className="text-slate-400">{label}</span>
                  </li>
                ))}
              </ul>
            </section>
            <section className="admin-card space-y-4 p-6">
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
                  Search &amp; share description
                </label>
                <textarea
                  id="metaDescription"
                  name="metaDescription"
                  rows={3}
                  maxLength={320}
                  defaultValue={page?.metaDescription ?? ''}
                  className="admin-input"
                />
              </div>
            </section>
            <div className="flex gap-3">
              {readOnly ? null : (
                <button
                  type="submit"
                  className="admin-btn-primary flex-1 py-2.5"
                  aria-busy={pending}
                >
                  {pending ? 'Saving…' : page ? 'Save page' : 'Add page'}
                </button>
              )}
              <Link href="/admin/pages" className="admin-btn-secondary">
                {readOnly ? 'Back' : 'Cancel'}
              </Link>
            </div>
          </div>
        </fieldset>
      </form>
    </>
  );
}
