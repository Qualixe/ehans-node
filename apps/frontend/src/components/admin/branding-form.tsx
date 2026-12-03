'use client';

import { DEFAULT_FAVICON, DEFAULT_LOGO } from '@ehans/shared';
import { useActionState, useState } from 'react';
import type { SettingsFormState } from '@/app/admin/(panel)/settings/actions';
import { FormErrors } from './feedback';
import { submitKeepingValues } from '@/lib/admin/submit-keeping-values';

const FILE_INPUT =
  'admin-input file:mr-3 file:rounded-md file:border-0 file:bg-ink-700 file:px-3 file:py-1 file:text-slate-200';

function ImageField({
  name,
  resetName,
  title,
  hint,
  current,
  fallback,
  previewClass,
  accept,
}: {
  name: 'logo' | 'favicon';
  resetName: 'resetLogo' | 'resetFavicon';
  title: string;
  hint: string;
  current: string;
  fallback: string;
  previewClass: string;
  accept: string;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  const [reset, setReset] = useState(false);
  const shown = preview ?? (reset ? fallback : current);
  const custom = current !== fallback;

  return (
    <section className="admin-card space-y-4 p-6">
      <div>
        <h2 className="font-bold text-fg">{title}</h2>
        <p className="mt-1 text-sm text-slate-400">{hint}</p>
      </div>
      <div className="grid place-items-center rounded-xl bg-white p-6 ring-1 ring-ink-600">
        <img src={shown} alt="" className={previewClass} />
      </div>
      <input
        type="file"
        name={name}
        accept={accept}
        className={FILE_INPUT}
        onChange={(e) => {
          const file = e.target.files?.[0];
          setPreview(file ? URL.createObjectURL(file) : null);
          if (file) setReset(false);
        }}
      />
      {custom ? (
        <label className="flex items-center gap-2 text-sm text-slate-300">
          <input
            type="checkbox"
            name={resetName}
            value="1"
            checked={reset}
            disabled={preview !== null}
            onChange={(e) => setReset(e.target.checked)}
            className="size-4 accent-blue-600"
          />
          Go back to the original
        </label>
      ) : null}
    </section>
  );
}

/** Settings → Branding: the store logo and the browser-tab icon. */
export function BrandingForm({
  logo,
  favicon,
  action,
  readOnly,
}: {
  logo: string;
  favicon: string;
  action: (prev: SettingsFormState, form: FormData) => Promise<SettingsFormState>;
  readOnly: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <>
      <FormErrors errors={state.errors} />
      <form action={formAction} onSubmit={submitKeepingValues(formAction)} className="space-y-6">
        <fieldset disabled={readOnly || pending} className="grid gap-6 lg:grid-cols-2">
          <ImageField
            name="logo"
            resetName="resetLogo"
            title="Logo"
            hint="Header, footer and the admin sign-in page. An SVG, or a wide PNG or WebP with a transparent background (about 300 × 70). Up to 2 MB."
            accept="image/svg+xml,.svg,image/png,image/webp,image/jpeg"
            current={logo}
            fallback={DEFAULT_LOGO}
            previewClass="max-h-20 w-auto max-w-full object-contain"
          />
          <ImageField
            name="favicon"
            resetName="resetFavicon"
            title="Browser tab icon"
            hint="The small square icon in the browser tab and bookmarks. Square PNG, 512 × 512 is ideal. Up to 512 KB."
            accept="image/png,image/webp,image/jpeg"
            current={favicon}
            fallback={DEFAULT_FAVICON}
            previewClass="size-16 object-contain"
          />
        </fieldset>
        {readOnly ? null : (
          <button type="submit" className="admin-btn-primary py-2.5" aria-busy={pending}>
            {pending ? 'Saving…' : 'Save branding'}
          </button>
        )}
      </form>
    </>
  );
}
