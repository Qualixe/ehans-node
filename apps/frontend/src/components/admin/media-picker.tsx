'use client';

import {
  type MediaFileRow,
  type MediaSizeFilter,
  type MediaSort,
  type MediaUsageFilter,
  formatBytes,
} from '@ehans/shared';
import { useEffect, useRef, useState } from 'react';
import { pickerMedia, pickerUpload } from '@/app/admin/(panel)/media/actions';
import { AdminIcon } from './icon';
import { extOf, refusal } from './media-library';

const SORTS: [MediaSort, string][] = [
  ['newest', 'Date added (newest first)'],
  ['oldest', 'Date added (oldest first)'],
  ['name', 'File name (A–Z)'],
  ['name_desc', 'File name (Z–A)'],
  ['largest', 'File size (largest first)'],
  ['smallest', 'File size (smallest first)'],
];
const SIZES: Record<MediaSizeFilter, string> = {
  all: 'Any size',
  small: 'Under 1 MB',
  medium: '1–10 MB',
  large: 'Over 10 MB',
};
const USAGES: Record<MediaUsageFilter, string> = {
  all: 'Anywhere or nowhere',
  used: 'Used somewhere',
  unused: 'Not used yet',
};

type Menu = 'sort' | 'view' | 'size' | 'usage' | null;

/**
 * Shopify's "Select file" window (opened by the "Add media" / "Add video" tile): search, Sort,
 * grid / list view, File size and Used in filters, a drop zone with "Add media" (uploads go to
 * Content → Files and come back selected), a grid with a checkbox on each file, Cancel / Done.
 * More files load as you scroll.
 */
export function MediaPicker({
  kind,
  max,
  taken,
  onPick,
  onClose,
}: {
  kind: 'image' | 'video';
  /** most files that can still be added */
  max: number;
  /** paths already on the form */
  taken: string[];
  onPick: (files: MediaFileRow[]) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<MediaSort>('newest');
  const [size, setSize] = useState<MediaSizeFilter>('all');
  const [usage, setUsage] = useState<MediaUsageFilter>('all');
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [menu, setMenu] = useState<Menu>(null);
  const [files, setFiles] = useState<MediaFileRow[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<MediaFileRow[]>([]);
  const [uploading, setUploading] = useState<string[]>([]);
  const [dropping, setDropping] = useState(false);
  const [reload, setReload] = useState(0);
  const label = kind === 'image' ? 'images' : 'videos';
  const accept = kind === 'image' ? 'image/jpeg,image/png,image/webp' : 'video/mp4,video/webm';

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
  }, []);

  // search as you type
  useEffect(() => {
    const t = window.setTimeout(() => setQuery(q.trim()), 350);
    return () => window.clearTimeout(t);
  }, [q]);

  // page 1 again whenever the search, sort or filters change; later pages are appended
  const key = `${query}|${sort}|${size}|${usage}|${reload}`;
  const [loadedKey, setLoadedKey] = useState('');
  useEffect(() => {
    let live = true;
    const first = loadedKey !== key;
    const want = first ? 1 : page;
    void pickerMedia({ kind, q: query, sort, size, usage, page: want }).then((r) => {
      if (!live) return;
      setLoading(false);
      if (!r.ok) return setError(r.errors.join(' '));
      setError(null);
      setPages(r.data.totalPages);
      setFiles((prev) => (want === 1 ? r.data.items : [...prev, ...r.data.items]));
      if (first) {
        setPage(1);
        setLoadedKey(key);
      }
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, page]);

  // load the next page when the end of the list comes into view
  useEffect(() => {
    const el = end.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting && !loading && page < pages && loadedKey === key) {
        setLoading(true);
        setPage((p) => p + 1);
      }
    });
    io.observe(el);
    return () => io.disconnect();
  }, [loading, page, pages, loadedKey, key]);

  const toggle = (file: MediaFileRow) =>
    setChosen((prev) =>
      prev.some((f) => f.id === file.id)
        ? prev.filter((f) => f.id !== file.id)
        : max === 1
          ? [file]
          : prev.length < max
            ? [...prev, file]
            : prev,
    );

  const upload = async (list: File[]) => {
    const notes: string[] = [];
    const ok = list.filter((f) => {
      const right = kind === 'image' ? f.type.startsWith('image/') : f.type.startsWith('video/');
      const why = right ? refusal(f) : `${f.name}: choose ${label} here.`;
      if (why) notes.push(why);
      return !why;
    });
    setUploading(ok.map((f) => f.name));
    const added: MediaFileRow[] = [];
    for (const file of ok) {
      const fd = new FormData();
      fd.append('files', file, file.name);
      const r = await pickerUpload(fd).catch(() => ({
        ok: false as const,
        errors: [`${file.name} could not be uploaded.`],
      }));
      if (r.ok) {
        added.push(...r.items);
        notes.push(...r.refused);
      } else notes.push(...r.errors);
      setUploading((prev) => prev.filter((n) => n !== file.name));
    }
    setError(notes.length ? notes.join(' ') : null);
    if (added.length) {
      // new uploads come back selected, as on Shopify
      setChosen((prev) => (max === 1 ? added.slice(-1) : [...prev, ...added].slice(0, max)));
      setQ('');
      setQuery('');
      setSort('newest');
      setReload((n) => n + 1);
    }
  };

  const pill = (active: boolean) =>
    `flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium ${active ? 'border-ink-500 bg-ink-700 text-slate-100' : 'border-dashed border-ink-500 text-slate-300 hover:bg-ink-800'}`;

  return (
    <dialog
      ref={dialog}
      className="m-auto h-[min(48rem,calc(100vh-2rem))] w-[min(61rem,calc(100vw-2rem))] rounded-2xl bg-transparent p-0 backdrop:bg-black/50"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialog.current) dialog.current?.close();
        else if (!(e.target as HTMLElement).closest('[data-menu]')) setMenu(null);
      }}
    >
      <div
        className="relative flex h-full flex-col overflow-hidden rounded-2xl bg-ink-900 shadow-2xl"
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
        {/* header */}
        <div className="flex items-center justify-between px-5 pt-5 pb-3">
          <h2 className="text-[15px] font-semibold text-slate-100">Select file</h2>
          <button
            type="button"
            className="grid size-8 place-items-center rounded-full text-slate-400 ring-1 ring-ink-600 hover:bg-ink-800 hover:text-slate-100"
            onClick={() => dialog.current?.close()}
            aria-label="Close"
          >
            <AdminIcon name="x" className="size-4" />
          </button>
        </div>

        {/* search, sort, view, filters */}
        <div className="space-y-2.5 px-5 pb-3">
          <div className="flex items-center gap-2">
            <div className="relative max-w-[32rem] flex-1">
              <AdminIcon
                name="search"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-500"
              />
              <input
                className="admin-input w-full rounded-xl pl-9"
                placeholder="Search files"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                aria-label="Search files"
              />
            </div>
            <div className="ml-auto flex items-center gap-2">
              <div className="relative" data-menu>
                <button
                  type="button"
                  className="flex items-center gap-1.5 rounded-xl bg-ink-800 px-3 py-1.5 text-[13px] font-medium text-slate-200 ring-1 ring-ink-600 hover:bg-ink-700"
                  onClick={() => setMenu(menu === 'sort' ? null : 'sort')}
                  aria-expanded={menu === 'sort'}
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="size-4 fill-none stroke-current stroke-2"
                    aria-hidden="true"
                  >
                    <path
                      d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  Sort
                </button>
                {menu === 'sort' ? (
                  <div className="absolute top-full right-0 z-30 mt-1 w-60 rounded-xl bg-ink-900 p-1.5 shadow-xl ring-1 ring-ink-600">
                    {SORTS.map(([v, l]) => (
                      <button
                        key={v}
                        type="button"
                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[13px] hover:bg-ink-800 ${sort === v ? 'font-semibold text-slate-100' : 'text-slate-300'}`}
                        onClick={() => {
                          setSort(v);
                          setMenu(null);
                        }}
                      >
                        {l}
                        {sort === v ? <AdminIcon name="check" className="size-4" /> : null}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
              <div className="relative" data-menu>
                <button
                  type="button"
                  className="flex items-center gap-1 rounded-xl bg-ink-800 px-2.5 py-1.5 text-slate-200 ring-1 ring-ink-600 hover:bg-ink-700"
                  onClick={() => setMenu(menu === 'view' ? null : 'view')}
                  aria-label="Change view"
                  aria-expanded={menu === 'view'}
                >
                  <AdminIcon name={view === 'grid' ? 'grid' : 'bars'} className="size-4" />
                  <AdminIcon name="chevron-down" className="size-3.5" />
                </button>
                {menu === 'view' ? (
                  <div className="absolute top-full right-0 z-30 mt-1 w-36 rounded-xl bg-ink-900 p-1.5 shadow-xl ring-1 ring-ink-600">
                    {(['grid', 'list'] as const).map((v) => (
                      <button
                        key={v}
                        type="button"
                        className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] hover:bg-ink-800 ${view === v ? 'font-semibold text-slate-100' : 'text-slate-300'}`}
                        onClick={() => {
                          setView(v);
                          setMenu(null);
                        }}
                      >
                        <AdminIcon name={v === 'grid' ? 'grid' : 'bars'} className="size-4" />
                        {v === 'grid' ? 'Grid' : 'List'}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['size', 'File size', size, SIZES, setSize],
                ['usage', 'Used in', usage, USAGES, setUsage],
              ] as const
            ).map(([id, name, value, options, set]) => (
              <div key={id} className="relative" data-menu>
                <button
                  type="button"
                  className={pill(value !== 'all')}
                  onClick={() => setMenu(menu === id ? null : id)}
                  aria-expanded={menu === id}
                >
                  {value !== 'all'
                    ? `${name}: ${(options as Record<string, string>)[value]}`
                    : name}
                  <AdminIcon name="chevron-down" className="size-3" />
                </button>
                {menu === id ? (
                  <div className="absolute top-full left-0 z-30 mt-1 w-52 rounded-xl bg-ink-900 p-1.5 shadow-xl ring-1 ring-ink-600">
                    {Object.entries(options).map(([v, l]) => (
                      <button
                        key={v}
                        type="button"
                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[13px] hover:bg-ink-800 ${value === v ? 'font-semibold text-slate-100' : 'text-slate-300'}`}
                        onClick={() => {
                          (set as (x: string) => void)(v);
                          setMenu(null);
                        }}
                      >
                        {l}
                        {value === v ? <AdminIcon name="check" className="size-4" /> : null}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ))}
            {size !== 'all' || usage !== 'all' ? (
              <button
                type="button"
                className="text-xs font-medium text-blue-400 hover:underline"
                onClick={() => {
                  setSize('all');
                  setUsage('all');
                }}
              >
                Clear all
              </button>
            ) : null}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">
          {/* drop zone */}
          <div
            className={`mb-4 flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-9 text-center ${dropping ? 'border-blue-500 bg-blue-500/5' : 'border-ink-500'}`}
          >
            <button
              type="button"
              className="rounded-lg bg-ink-800 px-3 py-1.5 text-[13px] font-medium text-slate-100 ring-1 ring-ink-600 hover:bg-ink-700 disabled:opacity-50"
              onClick={() => input.current?.click()}
              disabled={uploading.length > 0}
            >
              {kind === 'image' ? 'Add media' : 'Add video'}
            </button>
            <p className="text-xs text-slate-500">
              {dropping
                ? 'Drop files to upload'
                : kind === 'image'
                  ? 'Drag and drop images (JPG, PNG or WebP up to 4 MB)'
                  : 'Drag and drop videos (MP4 or WebM up to 40 MB)'}
            </p>
            <input
              ref={input}
              type="file"
              accept={accept}
              multiple={max > 1}
              hidden
              onChange={(e) => {
                void upload([...(e.target.files ?? [])]);
                e.target.value = '';
              }}
            />
          </div>

          {error ? <p className="mb-3 text-[13px] text-rose-400">{error}</p> : null}

          {view === 'grid' ? (
            <div className="grid grid-cols-2 gap-1 sm:grid-cols-4 lg:grid-cols-6">
              {uploading.map((name) => (
                <div key={name} className="rounded-xl p-2.5">
                  <div className="grid aspect-square place-items-center rounded-lg border border-ink-600 bg-ink-800">
                    <span className="size-5 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
                  </div>
                  <p className="mt-2 truncate text-center text-xs text-slate-400">{name}</p>
                  <p className="text-center text-[11px] text-slate-500">Uploading…</p>
                </div>
              ))}
              {files.map((file) => {
                const added = taken.includes(file.path);
                const on = chosen.some((f) => f.id === file.id);
                return (
                  <button
                    key={file.id}
                    type="button"
                    disabled={added}
                    onClick={() => toggle(file)}
                    className={`group rounded-xl p-2.5 text-center transition-colors ${on ? 'bg-ink-700' : 'hover:bg-ink-800'} ${added ? 'cursor-not-allowed opacity-40' : ''}`}
                    title={added ? 'Already added' : file.name}
                  >
                    <span className="relative grid aspect-square place-items-center overflow-hidden rounded-lg border border-ink-600 bg-ink-900 p-1.5">
                      {file.kind === 'image' ? (
                        <img
                          src={file.path}
                          alt=""
                          loading="lazy"
                          className="max-h-full max-w-full object-contain"
                        />
                      ) : (
                        <video
                          src={`${file.path}#t=0.5`}
                          preload="metadata"
                          muted
                          className="max-h-full max-w-full object-contain"
                        />
                      )}
                      <Tick on={on} />
                    </span>
                    <span className="mt-2 block truncate text-xs text-slate-200">{file.name}</span>
                    <span className="block text-[11px] text-slate-500">
                      {added ? 'Added' : extOf(file.path)}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="divide-y divide-ink-700 overflow-hidden rounded-xl ring-1 ring-ink-700">
              {uploading.map((name) => (
                <div
                  key={name}
                  className="flex items-center gap-3 px-3 py-2 text-[13px] text-slate-400"
                >
                  <span className="size-4 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
                  <span className="truncate">{name}</span>
                  <span className="ml-auto text-xs">Uploading…</span>
                </div>
              ))}
              {files.map((file) => {
                const added = taken.includes(file.path);
                const on = chosen.some((f) => f.id === file.id);
                return (
                  <button
                    key={file.id}
                    type="button"
                    disabled={added}
                    onClick={() => toggle(file)}
                    className={`flex w-full items-center gap-3 px-3 py-2 text-left ${on ? 'bg-ink-700' : 'hover:bg-ink-800'} ${added ? 'cursor-not-allowed opacity-40' : ''}`}
                  >
                    <span className="relative size-4 shrink-0">
                      <Tick on={on} inline />
                    </span>
                    <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg border border-ink-600 bg-ink-900">
                      {file.kind === 'image' ? (
                        <img
                          src={file.path}
                          alt=""
                          loading="lazy"
                          className="size-full object-cover"
                        />
                      ) : (
                        <video
                          src={`${file.path}#t=0.5`}
                          preload="metadata"
                          muted
                          className="size-full object-cover"
                        />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] text-slate-200">{file.name}</span>
                      <span className="block text-[11px] text-slate-500">
                        {extOf(file.path)} · {formatBytes(file.bytes)}
                        {added ? ' · Added' : ''}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {!loading && !files.length && !uploading.length ? (
            <p className="py-8 text-center text-[13px] text-slate-400">
              {query || size !== 'all' || usage !== 'all'
                ? 'No files found. Try changing the search or filters.'
                : `No ${label} yet. Use “${kind === 'image' ? 'Add media' : 'Add video'}” or drop files above.`}
            </p>
          ) : null}
          <div ref={end} className="h-6" />
          {loading && files.length ? (
            <p className="text-center text-xs text-slate-500">Loading more…</p>
          ) : null}
        </div>

        {/* footer */}
        <div className="flex items-center gap-2 border-t border-ink-700 px-5 py-3">
          <span className="text-[13px] text-slate-400">
            {chosen.length ? `${chosen.length} selected` : max > 1 ? `Select up to ${max}` : ''}
          </span>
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
              disabled={!chosen.length || uploading.length > 0}
              onClick={() => {
                onPick(chosen);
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

/** The checkbox in a tile's corner (black when chosen, like Shopify). */
function Tick({ on, inline = false }: { on: boolean; inline?: boolean }) {
  return (
    <span
      className={`${inline ? 'absolute inset-0' : 'absolute top-2 left-2'} grid size-4 place-items-center rounded border ${on ? 'border-slate-100 bg-slate-100 text-ink-900' : 'border-slate-400 bg-ink-900/90'}`}
      aria-hidden="true"
    >
      {on ? <AdminIcon name="check" className="size-3" /> : null}
    </span>
  );
}
