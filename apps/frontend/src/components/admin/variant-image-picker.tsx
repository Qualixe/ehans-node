'use client';

import { useState } from 'react';
import { AdminIcon } from './icon';
import { MediaPicker } from './media-picker';

type Img = { id: string; path: string };

const Picture = ({ className }: { className: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <circle cx="9" cy="10" r="2" />
    <path d="M21 16l-5-5-9 9" />
  </svg>
);

/**
 * A variant's image, like Shopify: the cell is a small thumbnail (or an empty box with a picture
 * icon); clicking it opens the same "Select file" window as the product's "Add media". A photo
 * already on the product is linked by id; any other file joins the product's photos and is
 * linked by its path when the product is saved.
 */
export function VariantImagePicker({
  images,
  imageId,
  imagePath,
  label,
  disabled,
  onChange,
}: {
  /** the product's photos (saved) */
  images: Img[];
  imageId: string | null;
  imagePath: string | null;
  /** the variant's name, for the button */
  label: string;
  disabled: boolean;
  onChange: (pick: { imageId: string | null; imagePath: string | null }) => void;
}) {
  const [open, setOpen] = useState(false);
  const src = images.find((i) => i.id === imageId)?.path ?? imagePath ?? null;
  return (
    <span className="relative inline-block">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        title={src ? 'Change image' : 'Add image'}
        aria-label={`${src ? 'Change' : 'Add'} image of ${label}`}
        className={`grid size-10 place-items-center overflow-hidden rounded-lg border bg-ink-900 transition-colors disabled:cursor-not-allowed ${src ? 'border-ink-600 hover:border-slate-400' : 'border-dashed border-ink-500 text-slate-400 hover:border-slate-400 hover:text-slate-200'}`}
      >
        {src ? (
          <img src={src} alt="" className="size-full object-cover" />
        ) : (
          <Picture className="size-5" />
        )}
      </button>
      {src && !disabled ? (
        <button
          type="button"
          onClick={() => onChange({ imageId: null, imagePath: null })}
          title="Remove image"
          aria-label={`Remove image of ${label}`}
          className="absolute -top-1.5 -right-1.5 grid size-4 place-items-center rounded-full bg-ink-700 text-slate-200 ring-1 ring-ink-500 hover:bg-rose-500 hover:text-white"
        >
          <AdminIcon name="x" className="size-2.5" />
        </button>
      ) : null}
      {open ? (
        <MediaPicker
          kind="image"
          max={1}
          taken={[]}
          onPick={(files) => {
            const file = files[0];
            if (!file) return;
            const own = images.find((i) => i.path === file.path);
            onChange(
              own ? { imageId: own.id, imagePath: null } : { imageId: null, imagePath: file.path },
            );
          }}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </span>
  );
}
