'use client';

import { useEffect, useRef, useState } from 'react';
import { AdminIcon } from './icon';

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
 * icon); clicking it opens "Update variant image" with the product's photos to choose from.
 */
export function VariantImagePicker({
  images,
  value,
  label,
  disabled,
  onChange,
}: {
  images: Img[];
  value: string | null;
  /** the variant's name, for the button and the window title */
  label: string;
  disabled: boolean;
  onChange: (imageId: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const current = images.find((i) => i.id === value) ?? null;
  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        title={current ? 'Change image' : 'Add image'}
        aria-label={`${current ? 'Change' : 'Add'} image of ${label}`}
        className={`grid size-10 place-items-center overflow-hidden rounded-lg border bg-ink-900 transition-colors disabled:cursor-not-allowed ${current ? 'border-ink-600 hover:border-slate-400' : 'border-dashed border-ink-500 text-slate-400 hover:border-slate-400 hover:text-slate-200'}`}
      >
        {current ? (
          <img src={current.path} alt="" className="size-full object-cover" />
        ) : (
          <Picture className="size-5" />
        )}
      </button>
      {open ? (
        <PickerDialog
          images={images}
          value={value}
          label={label}
          onClose={() => setOpen(false)}
          onPick={onChange}
        />
      ) : null}
    </>
  );
}

function PickerDialog({
  images,
  value,
  label,
  onClose,
  onPick,
}: {
  images: Img[];
  value: string | null;
  label: string;
  onClose: () => void;
  onPick: (imageId: string | null) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [chosen, setChosen] = useState<string | null>(value);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const close = () => dialog.current?.close();
  return (
    <dialog
      ref={dialog}
      className="m-auto w-[min(40rem,calc(100vw-2rem))] rounded-2xl bg-transparent p-0 backdrop:bg-black/50"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div className="flex max-h-[calc(100vh-2rem)] flex-col overflow-hidden rounded-2xl bg-ink-900 shadow-2xl">
        <div className="flex items-center justify-between px-5 pt-5 pb-3">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-slate-100">Update variant image</h2>
            <p className="truncate text-xs text-slate-400">{label}</p>
          </div>
          <button
            type="button"
            className="grid size-8 place-items-center rounded-full text-slate-400 ring-1 ring-ink-600 hover:bg-ink-800 hover:text-slate-100"
            onClick={close}
            aria-label="Close"
          >
            <AdminIcon name="x" className="size-4" />
          </button>
        </div>
        <div className="grid grid-cols-3 gap-2 overflow-y-auto px-5 pb-4 sm:grid-cols-4">
          {images.map((img, i) => {
            const on = chosen === img.id;
            return (
              <button
                key={img.id}
                type="button"
                onClick={() => setChosen(on ? null : img.id)}
                onDoubleClick={() => {
                  onPick(img.id);
                  close();
                }}
                aria-pressed={on}
                aria-label={`Image ${i + 1}`}
                className={`relative aspect-square overflow-hidden rounded-xl border-2 bg-ink-800 transition-colors ${on ? 'border-blue-500' : 'border-ink-700 hover:border-ink-500'}`}
              >
                <img src={img.path} alt="" loading="lazy" className="size-full object-cover" />
                <span
                  className={`absolute top-2 left-2 grid size-4 place-items-center rounded border ${on ? 'border-slate-100 bg-slate-100 text-ink-900' : 'border-slate-400 bg-ink-900/90'}`}
                  aria-hidden="true"
                >
                  {on ? <AdminIcon name="check" className="size-3" /> : null}
                </span>
                {i === 0 ? (
                  <span className="absolute bottom-1.5 left-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    Main
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        <p className="px-5 pb-3 text-xs text-slate-500">
          Photos added since the last save can be picked after you save the product. No image = the
          product&apos;s main photo is shown.
        </p>
        <div className="flex items-center gap-2 border-t border-ink-700 px-5 py-3">
          {value ? (
            <button
              type="button"
              className="rounded-lg px-3 py-1.5 text-[13px] font-medium text-red-400 hover:bg-ink-800"
              onClick={() => {
                onPick(null);
                close();
              }}
            >
              Remove image
            </button>
          ) : null}
          <div className="ml-auto flex gap-2">
            <button
              type="button"
              className="rounded-lg px-3 py-1.5 text-[13px] font-medium text-slate-200 ring-1 ring-ink-600 hover:bg-ink-800"
              onClick={close}
            >
              Cancel
            </button>
            <button
              type="button"
              className="admin-btn-primary px-3 py-1.5 text-[13px]"
              disabled={chosen === value}
              onClick={() => {
                onPick(chosen);
                close();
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
