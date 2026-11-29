'use client';

import {
  type AdminFaq,
  FAQ_CATEGORIES,
  FAQ_CATEGORY_KEYS,
  STORE_PLACEHOLDERS,
} from '@ehans/shared';
import Link from 'next/link';
import { useActionState } from 'react';
import type { FaqFormState } from '@/app/admin/(panel)/faqs/actions';
import { submitKeepingValues } from '@/lib/admin/submit-keeping-values';
import { FormErrors } from './feedback';

/** Content → FAQs: add / edit a question. */
export function FaqForm({
  faq,
  action,
  readOnly,
}: {
  faq: AdminFaq | null;
  action: (prev: FaqFormState, form: FormData) => Promise<FaqFormState>;
  readOnly: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <>
      <FormErrors errors={state.errors} />
      <form
        action={formAction}
        onSubmit={submitKeepingValues(formAction)}
        className="grid gap-6 xl:grid-cols-12"
      >
        <fieldset disabled={readOnly || pending} className="contents">
          <section className="admin-card space-y-4 p-6 xl:col-span-8">
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="category" className="admin-label">
                  Tab *
                </label>
                <select
                  id="category"
                  name="category"
                  defaultValue={faq?.category ?? 'order'}
                  className="admin-input"
                >
                  {FAQ_CATEGORY_KEYS.map((k) => (
                    <option key={k} value={k}>
                      {FAQ_CATEGORIES[k]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="question" className="admin-label">
                Question *
              </label>
              <input
                id="question"
                name="question"
                defaultValue={faq?.question}
                required
                maxLength={300}
                className="admin-input font-semibold"
                placeholder="How long does delivery take?"
              />
            </div>
            <div>
              <label htmlFor="answer" className="admin-label">
                Answer *
              </label>
              <textarea
                id="answer"
                name="answer"
                rows={7}
                defaultValue={faq?.answer}
                required
                maxLength={3000}
                className="admin-input"
              />
              <p className="mt-1 text-xs text-slate-500">
                Plain text. Leave an empty line to start a new paragraph.
              </p>
            </div>
          </section>

          <div className="space-y-6 xl:col-span-4">
            <section className="admin-card space-y-3 p-6">
              <h2 className="font-bold text-fg">Store details in answers</h2>
              <p className="text-xs text-slate-400">
                Type these and the FAQ page shows the current value from Store settings:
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
            <section className="admin-card p-6">
              <label className="flex items-center justify-between gap-3 text-sm text-slate-200">
                Show on the FAQ page
                <input
                  type="checkbox"
                  name="isActive"
                  value="1"
                  defaultChecked={faq?.isActive ?? true}
                  className="size-5 accent-blue-600"
                />
              </label>
            </section>
            <div className="flex gap-3">
              {readOnly ? null : (
                <button
                  type="submit"
                  className="admin-btn-primary flex-1 py-2.5"
                  aria-busy={pending}
                >
                  {pending ? 'Saving…' : faq ? 'Save question' : 'Add question'}
                </button>
              )}
              <Link href="/admin/faqs" className="admin-btn-secondary">
                {readOnly ? 'Back' : 'Cancel'}
              </Link>
            </div>
          </div>
        </fieldset>
      </form>
    </>
  );
}
