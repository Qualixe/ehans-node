'use client';

import { useEffect, useRef, useState } from 'react';
import { pickerUpload } from '@/app/admin/(panel)/media/actions';
import { AdminIcon } from './icon';
import { refusal } from './media-library';

/** A product photo: saved ones have an id, ones picked from Files / uploaded here only a path. */
type Img = { id: string | null; path: string };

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
 * icon); clicking it opens a window with this product's photos only, plus "Upload". A saved photo
 * is linked by id; an uploaded one joins the product's photos (`onUploaded`) and is linked by its
 * path when the product is saved.
 */
export function VariantImagePicker({
  images,
  imageId,
  imagePath,
  label,
  disabled,
  onChange,
  onUploaded,
}: {
  /** the product's photos (saved) */
  images: Img[];
  imageId: string | null;
  imagePath: string | null;
  /** the variant's name, for the button */
  label: string;
  disabled: boolean;
  onChange: (pick: { imageId: string | null; imagePath: string | null }) => void;
  /** a photo uploaded here: add it to the product's photos too */
  onUploaded: (path: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const src = (imageId ? images.find((i) => i.id === imageId)?.path : null) ?? imagePath ?? null;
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
        <ProductImageDialog
          images={images}
          current={src}
          label={label}
          onPick={(img) =>
            onChange(
              img.id
                ? { imageId: img.id, imagePath: null }
                : { imageId: null, imagePath: img.path },
            )
          }
          onUploaded={onUploaded}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </span>
  );
}

/** "Select variant image": the product's photos and an Upload button (uploads join the product). */
function ProductImageDialog({
  images,
  current,
  label,
  onPick,
  onUploaded,
  onClose,
}: {
  images: Img[];
  current: string | null;
  label: string;
  onPick: (img: Img) => void;
  onUploaded: (path: string) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [chosen, setChosen] = useState<string | null>(current);
  const [uploaded, setUploaded] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dropping, setDropping] = useState(false);
  const list: Img[] = [
    ...images,
    ...uploaded
      .filter((p) => !images.some((i) => i.path === p))
      .map((path) => ({ id: null, path })),
  ];

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
  }, []);

  const upload = async (files: File[]) => {
    const file = files.find((f) => f.type.startsWith('image/'));
    if (!file) return setError('Choose an image (JPG, PNG or WebP).');
    const why = refusal(file);
    if (why) return setError(why);
    setError(null);
    setUploading(true);
    const fd = new FormData();
    fd.append('files', file, file.name);
    const r = await pickerUpload(fd).catch(() => ({
      ok: false as const,
      errors: [`${file.name} could not be uploaded.`],
    }));
    setUploading(false);
    if (!r.ok) return setError(r.errors.join(' '));
    const path = r.items[0]?.path;
    if (!path) return setError(r.refused.join(' ') || 'The upload failed. Try again.');
    setUploaded((prev) => [...prev, path]);
    setChosen(path);
    onUploaded(path);
  };

  return (
    <dialog
      ref={dialog}
      className="m-auto w-[min(40rem,calc(100vw-2rem))] rounded-2xl bg-transparent p-0 backdrop:bg-black/50"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialog.current) dialog.current?.close();
      }}
    >
      <div
        className={`relative flex max-h-[min(40rem,calc(100vh-2rem))] flex-col overflow-hidden rounded-2xl bg-ink-900 shadow-2xl ${dropping ? 'ring-2 ring-blue-500' : ''}`}
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes('Files')) return;
          e.preventDefault();
          setDropping(true);
        }}
        onDragLeave={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
          setDropping(false);
        }}
        onDrop={(e) => {
          if (!e.dataTransfer.files.length) return;
          e.preventDefault();
          setDropping(false);
          void upload([...e.dataTransfer.files]);
        }}
      >
        <div className="flex items-center justify-between px-5 pt-5 pb-3">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-slate-100">Select variant image</h2>
            <p className="truncate text-xs text-slate-400">{label}</p>
          </div>
          <button
            type="button"
            className="grid size-8 place-items-center rounded-full text-slate-400 ring-1 ring-ink-600 hover:bg-ink-800 hover:text-slate-100"
            onClick={() => dialog.current?.close()}
            aria-label="Close"
          >
            <AdminIcon name="x" className="size-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">
          {error ? (
            <p className="mb-3 rounded-lg bg-rose-500/10 px-3 py-2 text-xs text-rose-300 ring-1 ring-rose-500/20">
              {error}
            </p>
          ) : null}
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
            <button
              type="button"
              disabled={uploading}
              onClick={() => input.current?.click()}
              className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-ink-500 text-xs font-medium text-slate-300 hover:border-slate-400 hover:bg-ink-800 disabled:cursor-wait"
            >
              <AdminIcon name="plus" className="size-5" />
              {uploading ? 'Uploading…' : 'Upload'}
            </button>
            {list.map((img) => {
              const on = chosen === img.path;
              return (
                <button
                  key={img.path}
                  type="button"
                  onClick={() => setChosen(img.path)}
                  onDoubleClick={() => {
                    onPick(img);
                    dialog.current?.close();
                  }}
                  aria-pressed={on}
                  className={`relative aspect-square overflow-hidden rounded-xl bg-ink-800 ring-2 ${on ? 'ring-blue-500' : 'ring-transparent hover:ring-ink-500'}`}
                >
                  <img src={img.path} alt="" className="size-full object-cover" />
                  {on ? (
                    <span className="absolute top-1.5 left-1.5 grid size-4 place-items-center rounded bg-blue-500 text-white">
                      <AdminIcon name="check" className="size-3" />
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
          {!list.length ? (
            <p className="mt-3 text-xs text-slate-400">
              This product has no photos yet. Upload one, or drop it here; it is added to the
              product&apos;s photos too.
            </p>
          ) : (
            <p className="mt-3 text-xs text-slate-500">
              Uploads are added to the product&apos;s photos too. New photos dropped on the media
              grid show here once the product is saved.
            </p>
          )}
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            onChange={(e) => {
              void upload([...(e.target.files ?? [])]);
              e.target.value = '';
            }}
          />
        </div>

        <div className="flex items-center gap-2 border-t border-ink-700 px-5 py-3">
          <div className="ml-auto flex gap-2">
            <button
              type="button"
              className="rounded-lg px-3 py-1.5 text-[13px] font-medium text-slate-200 ring-1 ring-ink-600 hover:bg-ink-800"
              onClick={() => dialog.current?.close()}
            >
              Cancel
            </button>
            <button
              type="button"
              className="admin-btn-primary px-3 py-1.5 text-[13px]"
              disabled={!chosen || uploading}
              onClick={() => {
                const img = list.find((i) => i.path === chosen);
                if (img) onPick(img);
                dialog.current?.close();
              }}
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
