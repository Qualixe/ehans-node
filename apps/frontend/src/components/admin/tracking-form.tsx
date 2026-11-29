'use client';

import type { TrackingSettings } from '@ehans/shared';
import { useActionState } from 'react';
import type { TrackingFormState } from '@/app/admin/(panel)/marketing/tracking/actions';
import { FormErrors } from './feedback';
import { submitKeepingValues } from '@/lib/admin/submit-keeping-values';

const FIELDS: {
  name: keyof TrackingSettings;
  title: string;
  placeholder: string;
  hint: string;
}[] = [
  {
    name: 'facebookPixelId',
    title: 'Meta (Facebook & Instagram) Pixel ID',
    placeholder: '123456789012345',
    hint: 'Events Manager → Data sources → your pixel → the number under its name.',
  },
  {
    name: 'googleTagId',
    title: 'Google tag ID',
    placeholder: 'G-ABC123XYZ or AW-123456789',
    hint: 'Google Analytics 4 (G-…) or Google Ads (AW-…), from the tag’s setup page.',
  },
  {
    name: 'tiktokPixelId',
    title: 'TikTok Pixel ID',
    placeholder: 'C1ABCDEF2GHIJKLMN3OP',
    hint: 'TikTok Ads Manager → Tools → Events → your web pixel.',
  },
];

/** Marketing → Pixels & tracking. */
export function TrackingForm({
  settings,
  action,
  readOnly,
}: {
  settings: TrackingSettings;
  action: (prev: TrackingFormState, form: FormData) => Promise<TrackingFormState>;
  readOnly: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <>
      <FormErrors errors={state.errors} />
      <form
        action={formAction}
        onSubmit={submitKeepingValues(formAction)}
        className="admin-card space-y-5 p-6"
      >
        <fieldset disabled={readOnly || pending} className="space-y-5">
          {FIELDS.map((f) => (
            <div key={f.name}>
              <label htmlFor={f.name} className="admin-label flex items-center gap-2">
                {f.title}
                {settings[f.name] ? (
                  <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-400 ring-1 ring-emerald-500/30">
                    ON
                  </span>
                ) : null}
              </label>
              <input
                id={f.name}
                name={f.name}
                defaultValue={settings[f.name] ?? ''}
                placeholder={f.placeholder}
                maxLength={30}
                autoComplete="off"
                spellCheck={false}
                className="admin-input font-mono"
              />
              <p className="mt-1 text-xs text-slate-500">{f.hint} Leave empty to turn it off.</p>
            </div>
          ))}
          {readOnly ? null : (
            <button type="submit" className="admin-btn-primary" aria-busy={pending}>
              {pending ? 'Saving…' : 'Save pixels'}
            </button>
          )}
        </fieldset>
      </form>
    </>
  );
}
