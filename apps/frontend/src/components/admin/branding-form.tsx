'use client';

import { DEFAULT_FAVICON, DEFAULT_LOGO } from '@ehans/shared';
import { useActionState, useRef, useState } from 'react';
import type { SettingsFormState } from '@/app/admin/(panel)/settings/actions';
import { FormErrors } from './feedback';
import { submitKeepingValues } from '@/lib/admin/submit-keeping-values';

/** Width of the PNG copy made for emails (shown at 190 px, so sharp on 2× / 3× screens). */
const EMAIL_LOGO_WIDTH = 600;

/**
 * Email apps don't show SVG or WebP: draw the chosen logo onto a canvas and return a PNG copy
 * (an animated SVG gives its resting frame). Null when the browser can't draw it.
 */
async function pngCopy(file: File): Promise<File | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const w = img.naturalWidth || 400;
    const h = img.naturalHeight || 100;
    const canvas = document.createElement('canvas');
    canvas.width = EMAIL_LOGO_WIDTH;
    canvas.height = Math.max(1, Math.round((h / w) * EMAIL_LOGO_WIDTH));
    canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
    return blob ? new File([blob], 'logo-email.png', { type: 'image/png' }) : null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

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
  const emailCopy = useRef<HTMLInputElement>(null);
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
          const copy = emailCopy.current;
          if (!copy) return;
          copy.value = '';
          if (file && /svg|webp/i.test(file.type || file.name)) {
            void pngCopy(file).then((png) => {
              if (!png || e.target.files?.[0] !== file) return;
              const list = new DataTransfer();
              list.items.add(png);
              copy.files = list.files;
            });
          }
        }}
      />
      {name === 'logo' ? (
        <input ref={emailCopy} type="file" name="emailLogo" hidden tabIndex={-1} />
      ) : null}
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
            hint="Header, footer and the admin sign-in page. An SVG, or a wide PNG or WebP with a transparent background (about 300 × 70). Up to 2 MB. Emails get a PNG copy (email apps can't show SVG or WebP)."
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
