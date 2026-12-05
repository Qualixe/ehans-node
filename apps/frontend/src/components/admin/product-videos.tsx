'use client';

import { useRef, useState } from 'react';
import { uploadProductVideo } from '@/app/admin/(panel)/products/form-actions';
import { AdminIcon } from './icon';

const MAX_VIDEOS = 2;
const MAX_MB = 40;

/**
 * Product form: the videos shown under the product page tabs ("ভিডিওতে দেখুন", client demo).
 * Each file is uploaded as soon as it is picked; the product keeps it once the form is saved.
 */
export function ProductVideos({
  value,
  disabled,
  onChange,
}: {
  value: string[];
  disabled: boolean;
  onChange: (videos: string[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    if (file.size > MAX_MB * 1024 * 1024) {
      setError(`The video may not be greater than ${MAX_MB} MB.`);
      return;
    }
    setBusy(true);
    const fd = new FormData();
    fd.set('video', file, file.name);
    const r = await uploadProductVideo(fd).catch(() => ({
      ok: false as const,
      errors: ['The upload failed. Try again.'],
    }));
    setBusy(false);
    if (r.ok) onChange([...value, r.path]);
    else setError(r.errors.join(' '));
  };

  return (
    <div className="mt-5 space-y-3 border-t border-ink-600 pt-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-slate-200">
          Product videos{' '}
          <span className="font-normal text-slate-500">
            · up to {MAX_VIDEOS}, MP4 or WebM, {MAX_MB} MB each
          </span>
        </p>
      </div>
      {value.length ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {value.map((src, i) => (
            <div
              key={src}
              className="relative aspect-[9/16] overflow-hidden rounded-xl border border-ink-600 bg-black"
            >
              <video src={src} className="size-full object-cover" controls preload="metadata" />
              <button
                type="button"
                className="absolute top-1.5 right-1.5 grid size-7 place-items-center rounded-full bg-black/70 text-white hover:bg-red-600"
                aria-label={`Remove video ${i + 1}`}
                disabled={disabled || busy}
                onClick={() => onChange(value.filter((v) => v !== src))}
              >
                <AdminIcon name="x" className="size-3.5" />
              </button>
            </div>
          ))}
        </div>
      ) : null}
      {value.length < MAX_VIDEOS ? (
        <>
          <button
            type="button"
            className="admin-btn-secondary"
            disabled={disabled || busy}
            aria-busy={busy}
            onClick={() => input.current?.click()}
          >
            <AdminIcon name="plus" className="size-4" />
            {busy ? 'Uploading…' : 'Upload video'}
          </button>
          <input
            ref={input}
            type="file"
            accept="video/mp4,video/webm"
            hidden
            onChange={(e) => {
              void pick(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </>
      ) : null}
      {error ? <p className="text-xs text-red-400">{error}</p> : null}
      <p className="text-xs text-slate-500">
        Shown on the product page under “ভিডিওতে দেখুন”, with the product photos as covers. Removed
        videos are deleted when you save.
      </p>
    </div>
  );
}
