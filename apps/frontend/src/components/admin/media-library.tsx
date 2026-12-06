'use client';

import {
  MEDIA_MAX_IMAGE_BYTES,
  MEDIA_MAX_VIDEO_BYTES,
  type MediaFileRow,
  type MediaKindFilter,
  type MediaPage,
  type MediaSizeFilter,
  type MediaSort,
  type MediaUsageFilter,
  formatBytes,
} from '@ehans/shared';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import {
  deleteMedia,
  replaceMedia,
  updateMedia,
  uploadMedia,
} from '@/app/admin/(panel)/media/actions';
import { AdminIcon } from './icon';

export interface FilesQuery {
  q: string;
  kind: MediaKindFilter;
  usage: MediaUsageFilter;
  size: MediaSizeFilter;
  sort: MediaSort;
  view: 'list' | 'grid';
  page: number;
}

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const VIDEO_TYPES = ['video/mp4', 'video/webm'];
export const MEDIA_ACCEPT = [...IMAGE_TYPES, ...VIDEO_TYPES].join(',');

/** Saved views across the top of the card, like Shopify's index tabs. */
const TABS: { label: string; kind: MediaKindFilter; usage: MediaUsageFilter }[] = [
  { label: 'All', kind: 'all', usage: 'all' },
  { label: 'Images', kind: 'image', usage: 'all' },
  { label: 'Videos', kind: 'video', usage: 'all' },
  { label: 'Not used', kind: 'all', usage: 'unused' },
];
const SORTS: { field: string; options: [MediaSort, string][] }[] = [
  {
    field: 'Date added',
    options: [
      ['newest', 'Newest first'],
      ['oldest', 'Oldest first'],
    ],
  },
  {
    field: 'File name',
    options: [
      ['name', 'A–Z'],
      ['name_desc', 'Z–A'],
    ],
  },
  {
    field: 'File size',
    options: [
      ['largest', 'Largest first'],
      ['smallest', 'Smallest first'],
    ],
  },
];
const KIND_LABEL: Record<MediaKindFilter, string> = {
  all: 'Any',
  image: 'Images',
  video: 'Videos',
};
const SIZE_LABEL: Record<MediaSizeFilter, string> = {
  all: 'Any',
  small: 'Under 1 MB',
  medium: '1–10 MB',
  large: 'Over 10 MB',
};
const USAGE_LABEL: Record<MediaUsageFilter, string> = {
  all: 'Any',
  used: 'Used',
  unused: 'Not used',
};

const shortDate = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'Asia/Dhaka',
});
const longDate = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'Asia/Dhaka',
});
const thisYear = new Date().getFullYear();
const added = (iso: string) => {
  const d = new Date(iso);
  return d.getFullYear() === thisYear
    ? shortDate.format(d)
    : `${shortDate.format(d)} ${d.getFullYear()}`;
};

export const extOf = (path: string) => (path.split('.').pop() ?? '').toUpperCase();

/** "2 products", "Home banners" … (Shopify's References column). */
export function referencesLabel(file: MediaFileRow): string {
  if (!file.uses.length) return '—';
  if (file.uses.length === 1) return file.uses[0]!.label.split(':')[0]!;
  return `${file.uses.length} places`;
}

/** Checks a file before it is sent (the API checks again). */
export function refusal(file: File): string | null {
  if (IMAGE_TYPES.includes(file.type)) {
    return file.size > MEDIA_MAX_IMAGE_BYTES ? `${file.name} is over 4 MB.` : null;
  }
  if (VIDEO_TYPES.includes(file.type)) {
    return file.size > MEDIA_MAX_VIDEO_BYTES ? `${file.name} is over 40 MB.` : null;
  }
  return `${file.name}: use JPG, PNG, WebP, MP4 or WebM.`;
}

type Note = { tone: 'ok' | 'error'; text: string };

/** Content → Files, laid out like Shopify's Files page. */
export function MediaLibrary({
  data,
  query,
  manage,
}: {
  data: MediaPage;
  query: FilesQuery;
  manage: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const input = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const [uploading, setUploading] = useState<{ key: string; name: string }[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [dropping, setDropping] = useState(false);
  const [searching, setSearching] = useState(
    Boolean(query.q) || query.size !== 'all' || query.usage === 'used',
  );
  const [q, setQ] = useState(query.q);
  const [menu, setMenu] = useState<'sort' | 'kind' | 'size' | 'usage' | null>(null);
  const [pending, start] = useTransition();
  const items = data.items;

  // the page re-reads after uploads / deletes: files that are gone drop out by themselves
  const selected = new Set([...picked].filter((id) => items.some((i) => i.id === id)));
  const openIndex = items.findIndex((i) => i.id === openId);
  const open = openIndex >= 0 ? items[openIndex]! : null;

  const go = (change: Partial<FilesQuery>) => {
    const next = { ...query, page: 1, ...change };
    const params = new URLSearchParams();
    if (next.q) params.set('q', next.q);
    if (next.kind !== 'all') params.set('kind', next.kind);
    if (next.usage !== 'all') params.set('usage', next.usage);
    if (next.size !== 'all') params.set('size', next.size);
    if (next.sort !== 'newest') params.set('sort', next.sort);
    if (next.view !== 'list') params.set('view', next.view);
    if (next.page > 1) params.set('page', String(next.page));
    setMenu(null);
    start(() => router.replace(`${pathname}${params.size ? `?${params.toString()}` : ''}`));
  };

  // search as you type (like Shopify), a moment after the last key
  useEffect(() => {
    if (q === query.q) return;
    const t = window.setTimeout(() => go({ q: q.trim() }), 400);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const upload = async (files: File[]) => {
    if (!manage || !files.length) return;
    const out: Note[] = [];
    const ok = files.filter((f) => {
      const why = refusal(f);
      if (why) out.push({ tone: 'error', text: why });
      return !why;
    });
    const rows = ok.map((f, i) => ({ key: `${Date.now()}-${i}`, name: f.name }));
    setUploading(rows);
    let saved = 0;
    for (const [i, file] of ok.entries()) {
      const fd = new FormData();
      fd.append('files', file, file.name);
      const r = await uploadMedia(fd).catch(() => ({
        ok: false as const,
        errors: [`${file.name} could not be uploaded.`],
      }));
      if (r.ok) {
        saved += r.items.length;
        out.push(...r.refused.map((text) => ({ tone: 'error' as const, text })));
      } else out.push(...r.errors.map((text) => ({ tone: 'error' as const, text })));
      setUploading((prev) => prev.filter((u) => u.key !== rows[i]!.key));
    }
    if (saved) {
      out.unshift({ tone: 'ok', text: `${saved} file${saved === 1 ? '' : 's'} uploaded` });
      go({ page: 1, sort: 'newest' });
    }
    setNotes(out);
  };

  const remove = (ids: string[]) => {
    const rows = items.filter((i) => ids.includes(i.id));
    if (rows.some((r) => r.uses.length)) {
      setNotes([
        {
          tone: 'error',
          text: 'Files that are used can’t be deleted. Remove them where they are used first.',
        },
      ]);
      return;
    }
    const what = ids.length === 1 ? `“${rows[0]?.name ?? 'this file'}”` : `${ids.length} files`;
    if (!window.confirm(`Delete ${what}? This can’t be undone.`)) return;
    start(async () => {
      const r = await deleteMedia(ids);
      if (r.ok) {
        setNotes([{ tone: 'ok', text: `${r.deleted} file${r.deleted === 1 ? '' : 's'} deleted` }]);
        setPicked(new Set());
        setOpenId(null);
        router.refresh();
      } else setNotes(r.errors.map((text) => ({ tone: 'error' as const, text })));
    });
  };

  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const allOnPage = items.length > 0 && items.every((i) => selected.has(i.id));
  const someOnPage = !allOnPage && items.some((i) => selected.has(i.id));
  const selectedUsed = items.filter((i) => selected.has(i.id) && i.uses.length).length;
  const tab = TABS.findIndex(
    (t) => t.kind === query.kind && t.usage === query.usage && query.size === 'all' && !query.q,
  );
  // any filter beyond the chosen tab (shows "Clear all" and the "No files found" text)
  const filters = [
    query.kind !== 'all' && tab < 0,
    query.size !== 'all',
    query.usage !== 'all' && tab < 0,
  ].filter(Boolean);
  const from = data.total ? (data.page - 1) * data.pageSize + 1 : 0;
  const to = Math.min(data.total, data.page * data.pageSize);

  return (
    <div
      onDragOver={(e) => {
        if (!manage || !e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        setDropping(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
        setDropping(false);
      }}
      onDrop={(e) => {
        if (!manage || !e.dataTransfer.files.length) return;
        e.preventDefault();
        setDropping(false);
        void upload([...e.dataTransfer.files]);
      }}
    >
      {/* Page header: title + primary action */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">Files</h1>
          <p className="text-xs text-slate-500">
            {data.stats.files} files · {formatBytes(data.stats.bytes)} used
          </p>
        </div>
        {manage ? (
          <>
            <button
              type="button"
              className="admin-btn-primary"
              onClick={() => input.current?.click()}
              disabled={uploading.length > 0}
            >
              Upload files
            </button>
            <input
              ref={input}
              type="file"
              accept={MEDIA_ACCEPT}
              multiple
              hidden
              onChange={(e) => {
                void upload([...(e.target.files ?? [])]);
                e.target.value = '';
              }}
            />
          </>
        ) : null}
      </div>

      {notes.length ? (
        <div className="mb-3 space-y-1" aria-live="polite">
          {notes.map((n, i) => (
            <div
              key={i}
              className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm ${n.tone === 'ok' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'}`}
            >
              {n.text}
              {i === 0 ? (
                <button
                  type="button"
                  onClick={() => setNotes([])}
                  aria-label="Dismiss"
                  className="opacity-70 hover:opacity-100"
                >
                  <AdminIcon name="x" className="size-4" />
                </button>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      <div
        className={`admin-card relative overflow-visible p-0 ${dropping ? 'ring-2 ring-blue-500' : ''}`}
      >
        {dropping ? (
          <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center rounded-[inherit] bg-blue-500/10 text-sm font-semibold text-blue-400 backdrop-blur-[1px]">
            Drop files to upload
          </div>
        ) : null}

        {/* Tabs + search/filter, sort and view buttons */}
        {searching ? (
          <div className="space-y-2 border-b border-ink-700 p-2">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <AdminIcon
                  name="search"
                  className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-slate-500"
                />
                <input
                  autoFocus
                  className="admin-input w-full pl-8"
                  placeholder="Searching all files"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  aria-label="Search files"
                />
              </div>
              <button
                type="button"
                className="admin-btn-secondary"
                onClick={() => {
                  setSearching(false);
                  setQ('');
                  go({ q: '', size: 'all', kind: 'all', usage: 'all' });
                }}
              >
                Cancel
              </button>
              <SortMenu
                value={query.sort}
                open={menu === 'sort'}
                onToggle={() => setMenu(menu === 'sort' ? null : 'sort')}
                onPick={(sort) => go({ sort })}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <FilterPill
                label="File type"
                value={query.kind}
                options={KIND_LABEL}
                open={menu === 'kind'}
                onToggle={() => setMenu(menu === 'kind' ? null : 'kind')}
                onPick={(kind) => go({ kind })}
              />
              <FilterPill
                label="File size"
                value={query.size}
                options={SIZE_LABEL}
                open={menu === 'size'}
                onToggle={() => setMenu(menu === 'size' ? null : 'size')}
                onPick={(size) => go({ size })}
              />
              <FilterPill
                label="Used in"
                value={query.usage}
                options={USAGE_LABEL}
                open={menu === 'usage'}
                onToggle={() => setMenu(menu === 'usage' ? null : 'usage')}
                onPick={(usage) => go({ usage })}
              />
              {filters.length || query.q ? (
                <button
                  type="button"
                  className="text-xs font-medium text-blue-400 hover:underline"
                  onClick={() => {
                    setQ('');
                    go({ q: '', size: 'all', kind: 'all', usage: 'all' });
                  }}
                >
                  Clear all
                </button>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-1 border-b border-ink-700 px-2 py-1.5">
            <div className="flex flex-1 flex-wrap gap-1">
              {TABS.map((t, i) => (
                <button
                  key={t.label}
                  type="button"
                  onClick={() => go({ kind: t.kind, usage: t.usage, size: 'all', q: '' })}
                  className={`rounded-lg px-3 py-1.5 text-[13px] font-medium ${tab === i ? 'bg-ink-700 text-slate-100' : 'text-slate-400 hover:bg-ink-800 hover:text-slate-200'}`}
                >
                  {t.label}
                  {t.usage === 'unused' && data.stats.unused ? (
                    <span className="ml-1 opacity-60">{data.stats.unused}</span>
                  ) : null}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="admin-btn-secondary px-2.5"
              onClick={() => setSearching(true)}
              title="Search and filter"
              aria-label="Search and filter"
            >
              <AdminIcon name="search" className="size-4" />
              <svg
                viewBox="0 0 24 24"
                className="size-4 fill-none stroke-current stroke-2"
                aria-hidden="true"
              >
                <path d="M4 6h16M7 12h10M10 18h4" strokeLinecap="round" />
              </svg>
            </button>
            <SortMenu
              value={query.sort}
              open={menu === 'sort'}
              onToggle={() => setMenu(menu === 'sort' ? null : 'sort')}
              onPick={(sort) => go({ sort })}
            />
            <div className="flex overflow-hidden rounded-lg ring-1 ring-ink-600">
              {(['list', 'grid'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => go({ view: v, page: query.page })}
                  className={`grid size-8 place-items-center ${query.view === v ? 'bg-ink-700 text-slate-100' : 'text-slate-400 hover:bg-ink-800'}`}
                  title={v === 'list' ? 'List view' : 'Grid view'}
                  aria-label={v === 'list' ? 'List view' : 'Grid view'}
                  aria-pressed={query.view === v}
                >
                  <AdminIcon name={v === 'list' ? 'bars' : 'grid'} className="size-4" />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Drop zone, as on Shopify's Files list */}
        {manage ? (
          <div className="border-b border-ink-700 p-3">
            <div className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-ink-600 px-4 py-5 text-center sm:flex-row sm:gap-4">
              <button
                type="button"
                className="admin-btn-secondary"
                onClick={() => input.current?.click()}
                disabled={uploading.length > 0}
              >
                Add files
              </button>
              <span className="text-xs text-slate-500">
                Drop files to upload · images up to 4 MB, videos up to 40 MB
              </span>
            </div>
          </div>
        ) : null}

        {/* Bulk actions bar (replaces the header when rows are selected) */}
        {selected.size ? (
          <div className="flex flex-wrap items-center gap-3 border-b border-ink-700 bg-ink-800 px-3 py-2">
            <Checkbox
              checked={allOnPage}
              mixed={someOnPage}
              onChange={() => setPicked(allOnPage ? new Set() : new Set(items.map((i) => i.id)))}
              label="Select all files on this page"
            />
            <span className="text-[13px] font-medium text-slate-200">{selected.size} selected</span>
            {selectedUsed ? (
              <span className="text-xs text-amber-400">{selectedUsed} used, can’t be deleted</span>
            ) : null}
            {manage ? (
              <button
                type="button"
                className="admin-btn-danger ml-auto px-3 py-1.5 text-xs"
                disabled={pending || selectedUsed > 0}
                onClick={() => remove([...selected])}
              >
                Delete files
              </button>
            ) : null}
          </div>
        ) : null}

        {uploading.length ? (
          <ul className="border-b border-ink-700">
            {uploading.map((u) => (
              <li
                key={u.key}
                className="flex items-center gap-3 px-3 py-2.5 text-[13px] text-slate-300"
              >
                <span className="size-4 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
                <span className="truncate">{u.name}</span>
                <span className="ml-auto text-xs text-slate-500">Uploading…</span>
              </li>
            ))}
          </ul>
        ) : null}

        <div className={pending ? 'opacity-60 transition-opacity' : ''}>
          {!items.length ? (
            <div className="grid place-items-center gap-2 px-6 py-14 text-center">
              <AdminIcon name="image" className="size-9 text-slate-500" />
              <p className="text-sm font-medium text-slate-200">
                {query.q || filters.length || tab > 0
                  ? 'No files found'
                  : 'Upload and manage your files'}
              </p>
              <p className="max-w-sm text-xs text-slate-500">
                {query.q || filters.length || tab > 0
                  ? 'Try changing the filters or search term.'
                  : 'Files are the images and videos used on products, collections, banners, posts and landing pages.'}
              </p>
            </div>
          ) : query.view === 'list' ? (
            <div className="overflow-x-auto">
              <table className="admin-table">
                {selected.size ? null : (
                  <thead>
                    <tr>
                      <th className="w-10">
                        <Checkbox
                          checked={false}
                          mixed={false}
                          onChange={() => setPicked(new Set(items.map((i) => i.id)))}
                          label="Select all files on this page"
                        />
                      </th>
                      <th>File name</th>
                      <th>Alt text</th>
                      <th>Date added</th>
                      <th>Size</th>
                      <th>References</th>
                      <th className="w-10">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                )}
                <tbody>
                  {items.map((file) => (
                    <tr
                      key={file.id}
                      className={`group cursor-pointer ${selected.has(file.id) ? 'bg-ink-800' : ''}`}
                      onClick={() => setOpenId(file.id)}
                    >
                      <td onClick={(e) => e.stopPropagation()} className="w-10">
                        <Checkbox
                          checked={selected.has(file.id)}
                          mixed={false}
                          onChange={() => toggle(file.id)}
                          label={`Select ${file.name}`}
                        />
                      </td>
                      <td>
                        <div className="flex items-center gap-3">
                          <Thumb file={file} className="size-10" />
                          <div className="min-w-0">
                            <p className="max-w-[18rem] truncate font-medium text-slate-100">
                              {file.name}
                            </p>
                            <p className="text-xs text-slate-500">{extOf(file.path)}</p>
                          </div>
                        </div>
                      </td>
                      <td className="max-w-[14rem] truncate text-slate-400">
                        {file.kind === 'image'
                          ? (file.alt ?? <span className="text-slate-600">—</span>)
                          : ''}
                      </td>
                      <td className="whitespace-nowrap text-slate-400">{added(file.createdAt)}</td>
                      <td className="whitespace-nowrap text-slate-400">
                        {formatBytes(file.bytes)}
                      </td>
                      <td className="whitespace-nowrap">
                        {file.uses.length ? (
                          <span className="text-blue-400">{referencesLabel(file)}</span>
                        ) : (
                          <span className="text-slate-600">—</span>
                        )}
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <CopyLink path={file.path} compact />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 p-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
              {items.map((file) => (
                <div
                  key={file.id}
                  className={`group relative overflow-hidden rounded-xl border bg-ink-800 ${selected.has(file.id) ? 'border-blue-500 ring-2 ring-blue-500' : 'border-ink-600'}`}
                >
                  <button
                    type="button"
                    className="block aspect-square w-full"
                    onClick={() => setOpenId(file.id)}
                    title={file.name}
                  >
                    <Thumb file={file} className="size-full rounded-none border-0" contain />
                  </button>
                  <div
                    className={`absolute top-2 left-2 ${selected.has(file.id) || selected.size ? 'block' : 'hidden group-hover:block'}`}
                  >
                    <Checkbox
                      checked={selected.has(file.id)}
                      mixed={false}
                      onChange={() => toggle(file.id)}
                      label={`Select ${file.name}`}
                    />
                  </div>
                  <div className="px-2.5 py-2">
                    <p className="truncate text-xs font-medium text-slate-200">{file.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {extOf(file.path)} · {formatBytes(file.bytes)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Pagination, Shopify style */}
        {data.total ? (
          <div className="flex items-center justify-center gap-3 border-t border-ink-700 px-3 py-2.5 text-xs text-slate-400">
            <button
              type="button"
              className="admin-btn-secondary size-8 justify-center p-0"
              disabled={data.page <= 1 || pending}
              onClick={() => go({ page: data.page - 1 })}
              aria-label="Previous page"
            >
              <AdminIcon name="chevron-right" className="size-4 rotate-180" />
            </button>
            <span>
              {from}–{to} of {data.total}
            </span>
            <button
              type="button"
              className="admin-btn-secondary size-8 justify-center p-0"
              disabled={data.page >= data.totalPages || pending}
              onClick={() => go({ page: data.page + 1 })}
              aria-label="Next page"
            >
              <AdminIcon name="chevron-right" className="size-4" />
            </button>
          </div>
        ) : null}
      </div>

      {open ? (
        <FileDetails
          key={open.id}
          file={open}
          manage={manage}
          busy={pending}
          position={`${openIndex + 1} of ${items.length}`}
          onPrev={openIndex > 0 ? () => setOpenId(items[openIndex - 1]!.id) : null}
          onNext={openIndex < items.length - 1 ? () => setOpenId(items[openIndex + 1]!.id) : null}
          onClose={() => setOpenId(null)}
          onDelete={() => remove([open.id])}
          onChanged={() => router.refresh()}
        />
      ) : null}
    </div>
  );
}

function Checkbox({
  checked,
  mixed,
  onChange,
  label,
}: {
  checked: boolean;
  mixed: boolean;
  onChange: () => void;
  label: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = mixed;
  }, [mixed]);
  return (
    <input
      ref={ref}
      type="checkbox"
      className="size-4 cursor-pointer rounded accent-blue-600"
      checked={checked}
      onChange={onChange}
      aria-label={label}
    />
  );
}

export function Thumb({
  file,
  className = '',
  contain = false,
}: {
  file: Pick<MediaFileRow, 'kind' | 'path' | 'alt'>;
  className?: string;
  contain?: boolean;
}) {
  return (
    <span
      className={`relative grid shrink-0 place-items-center overflow-hidden rounded-lg border border-ink-600 bg-ink-900 ${className}`}
    >
      {file.kind === 'image' ? (
        <img
          src={file.path}
          alt={file.alt ?? ''}
          loading="lazy"
          className={`size-full ${contain ? 'object-contain' : 'object-cover'}`}
        />
      ) : (
        <>
          <video
            src={`${file.path}#t=0.5`}
            preload="metadata"
            muted
            className="size-full object-cover"
          />
          <span className="absolute grid size-5 place-items-center rounded-full bg-black/60 text-white">
            <svg viewBox="0 0 24 24" className="size-2.5 fill-current" aria-hidden="true">
              <path d="M8 5v14l11-7z" />
            </svg>
          </span>
        </>
      )}
    </span>
  );
}

function CopyLink({ path, compact = false }: { path: string; compact?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={
        compact
          ? 'grid size-8 place-items-center rounded-lg text-slate-400 opacity-0 group-hover:opacity-100 hover:bg-ink-700 hover:text-slate-100 focus:opacity-100'
          : 'admin-btn-secondary'
      }
      title="Copy link"
      onClick={() => {
        void navigator.clipboard?.writeText(`${window.location.origin}${path}`).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1500);
        });
      }}
    >
      <AdminIcon name={copied ? 'check' : 'copy'} className="size-4" />
      {compact ? <span className="sr-only">Copy link</span> : copied ? 'Copied' : 'Copy link'}
    </button>
  );
}

function SortMenu({
  value,
  open,
  onToggle,
  onPick,
}: {
  value: MediaSort;
  open: boolean;
  onToggle: () => void;
  onPick: (sort: MediaSort) => void;
}) {
  return (
    <div className="relative">
      <button
        type="button"
        className="admin-btn-secondary px-2.5"
        onClick={onToggle}
        title="Sort"
        aria-label="Sort"
        aria-expanded={open}
      >
        <AdminIcon name="arrow-up" className="size-3.5" />
        <AdminIcon name="arrow-down" className="-ml-1.5 size-3.5" />
      </button>
      {open ? (
        <div className="absolute top-full right-0 z-30 mt-1 w-52 rounded-xl border border-ink-600 bg-ink-900 p-2 shadow-xl">
          <p className="px-2 pb-1 text-xs font-semibold text-slate-400">Sort by</p>
          {SORTS.map((group) => (
            <div key={group.field} className="py-1">
              <p className="px-2 py-0.5 text-[11px] text-slate-500">{group.field}</p>
              {group.options.map(([key, label]) => (
                <label
                  key={key}
                  className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-[13px] text-slate-200 hover:bg-ink-800"
                >
                  <input
                    type="radio"
                    name="files-sort"
                    className="accent-blue-600"
                    checked={value === key}
                    onChange={() => onPick(key)}
                  />
                  {label}
                </label>
              ))}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function FilterPill<T extends string>({
  label,
  value,
  options,
  open,
  onToggle,
  onPick,
}: {
  label: string;
  value: T;
  options: Record<T, string>;
  open: boolean;
  onToggle: () => void;
  onPick: (value: T) => void;
}) {
  const active = value !== 'all';
  return (
    <div className="relative">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={`flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium ${active ? 'border-transparent bg-ink-700 text-slate-100' : 'border-dashed border-ink-500 text-slate-300 hover:bg-ink-800'}`}
      >
        {active ? `${label}: ${options[value]}` : label}
        <AdminIcon name="chevron-down" className="size-3" />
      </button>
      {open ? (
        <div className="absolute top-full left-0 z-30 mt-1 w-44 rounded-xl border border-ink-600 bg-ink-900 p-2 shadow-xl">
          {(Object.keys(options) as T[]).map((key) => (
            <label
              key={key}
              className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-[13px] text-slate-200 hover:bg-ink-800"
            >
              <input
                type="radio"
                name={`files-${label}`}
                className="accent-blue-600"
                checked={value === key}
                onChange={() => onPick(key)}
              />
              {options[key]}
            </label>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Shopify's file window: preview on the left, alt text / details / references on the right. */
function FileDetails({
  file,
  manage,
  busy,
  position,
  onPrev,
  onNext,
  onClose,
  onDelete,
  onChanged,
}: {
  file: MediaFileRow;
  manage: boolean;
  busy: boolean;
  position: string;
  onPrev: (() => void) | null;
  onNext: (() => void) | null;
  onClose: () => void;
  onDelete: () => void;
  onChanged: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const replaceInput = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(file.name);
  const [alt, setAlt] = useState(file.alt ?? '');
  const [note, setNote] = useState<Note | null>(null);
  const [saving, start] = useTransition();

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
  }, []);

  // ← / → move between files, like Shopify
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea')) return;
      if (e.key === 'ArrowLeft') onPrev?.();
      if (e.key === 'ArrowRight') onNext?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onPrev, onNext]);

  const changed = name.trim() !== file.name || (alt.trim() || null) !== file.alt;

  const save = () =>
    start(async () => {
      const r = await updateMedia(file.id, { name: name.trim(), alt: alt.trim() || null });
      if (r.ok) {
        setNote({ tone: 'ok', text: 'File saved' });
        onChanged();
      } else setNote({ tone: 'error', text: r.errors.join(' ') });
    });

  const replace = (picked: File | undefined) => {
    if (!picked) return;
    const why = refusal(picked);
    if (why) return setNote({ tone: 'error', text: why });
    if (
      !window.confirm(
        `Replace “${file.name}” with ${picked.name}? It changes everywhere this file is used${file.uses.length ? ` (${file.uses.length} place${file.uses.length === 1 ? '' : 's'})` : ''}.`,
      )
    )
      return;
    start(async () => {
      const fd = new FormData();
      fd.set('file', picked, picked.name);
      const r = await replaceMedia(file.id, fd);
      if (r.ok) {
        setNote({ tone: 'ok', text: 'File replaced everywhere it is used' });
        onChanged();
      } else setNote({ tone: 'error', text: r.errors.join(' ') });
    });
  };

  const off = busy || saving;

  return (
    <dialog
      ref={dialog}
      className="m-auto h-[min(44rem,calc(100vh-2rem))] w-[min(72rem,calc(100vw-2rem))] rounded-2xl bg-transparent p-0 backdrop:bg-black/70"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialog.current) dialog.current?.close();
      }}
    >
      <div className="admin-card flex h-full flex-col overflow-hidden p-0">
        <div className="flex items-center gap-3 border-b border-ink-700 px-4 py-3">
          <h2 className="min-w-0 flex-1 truncate text-base font-semibold text-slate-100">
            {file.name}
          </h2>
          <span className="text-xs text-slate-500">{position}</span>
          <button
            type="button"
            className="admin-btn-secondary size-8 justify-center p-0"
            disabled={!onPrev}
            onClick={() => onPrev?.()}
            aria-label="Previous file"
          >
            <AdminIcon name="chevron-right" className="size-4 rotate-180" />
          </button>
          <button
            type="button"
            className="admin-btn-secondary size-8 justify-center p-0"
            disabled={!onNext}
            onClick={() => onNext?.()}
            aria-label="Next file"
          >
            <AdminIcon name="chevron-right" className="size-4" />
          </button>
          <button
            type="button"
            className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-ink-700 hover:text-slate-100"
            onClick={() => dialog.current?.close()}
            aria-label="Close"
          >
            <AdminIcon name="x" className="size-4" />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 md:grid-cols-[1fr_22rem]">
          <div
            className="grid min-h-56 place-items-center overflow-hidden p-4"
            style={{
              backgroundColor: '#f6f6f7',
              backgroundImage:
                'linear-gradient(45deg,#e3e3e5 25%,transparent 25%),linear-gradient(-45deg,#e3e3e5 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#e3e3e5 75%),linear-gradient(-45deg,transparent 75%,#e3e3e5 75%)',
              backgroundSize: '20px 20px',
              backgroundPosition: '0 0,0 10px,10px -10px,-10px 0',
            }}
          >
            {file.kind === 'image' ? (
              <img
                src={file.path}
                alt={file.alt ?? ''}
                className="max-h-full max-w-full object-contain"
              />
            ) : (
              <video
                src={file.path}
                controls
                className="max-h-full max-w-full rounded-lg bg-black"
              />
            )}
          </div>

          <div className="space-y-5 overflow-y-auto border-l border-ink-700 p-4">
            {file.kind === 'image' ? (
              <div>
                <label
                  htmlFor="file-alt"
                  className="mb-1 block text-[13px] font-medium text-slate-200"
                >
                  Alt text
                </label>
                <textarea
                  id="file-alt"
                  className="admin-input min-h-20 w-full"
                  value={alt}
                  maxLength={200}
                  disabled={!manage}
                  onChange={(e) => setAlt(e.target.value)}
                />
                <p className="mt-1 text-xs text-slate-500">
                  Describes the image for people using screen readers and for search engines.
                </p>
              </div>
            ) : null}

            <div>
              <label
                htmlFor="file-name"
                className="mb-1 block text-[13px] font-medium text-slate-200"
              >
                File name
              </label>
              <input
                id="file-name"
                className="admin-input w-full"
                value={name}
                maxLength={200}
                disabled={!manage}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div>
              <p className="mb-2 text-[13px] font-medium text-slate-200">Details</p>
              <dl className="space-y-1.5 text-[13px]">
                {[
                  ['Type', `${file.kind === 'video' ? 'Video' : 'Image'} · ${extOf(file.path)}`],
                  ['Size', formatBytes(file.bytes)],
                  ...(file.width && file.height
                    ? [['Dimensions', `${file.width} × ${file.height} px`]]
                    : []),
                  ['Date added', longDate.format(new Date(file.createdAt))],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3">
                    <dt className="text-slate-500">{k}</dt>
                    <dd className="text-right text-slate-300">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div>
              <p className="mb-2 text-[13px] font-medium text-slate-200">References</p>
              {file.uses.length ? (
                <ul className="space-y-1.5">
                  {file.uses.map((u) => (
                    <li key={u.label} className="text-[13px]">
                      {u.href ? (
                        <Link href={u.href} className="text-blue-400 hover:underline">
                          {u.label}
                        </Link>
                      ) : (
                        <span className="text-slate-300">{u.label}</span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[13px] text-slate-500">This file isn’t used anywhere yet.</p>
              )}
            </div>

            {note ? (
              <p
                className={`text-[13px] ${note.tone === 'ok' ? 'text-emerald-400' : 'text-rose-400'}`}
              >
                {note.text}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-ink-700 px-4 py-3">
          {manage ? (
            <button
              type="button"
              className="rounded-lg px-3 py-2 text-[13px] font-medium text-rose-400 hover:bg-rose-500/10 disabled:opacity-40"
              disabled={off || file.uses.length > 0}
              title={file.uses.length ? 'Remove it where it is used first' : 'Delete this file'}
              onClick={onDelete}
            >
              Delete file
            </button>
          ) : null}
          <div className="ml-auto flex flex-wrap gap-2">
            <CopyLink path={file.path} />
            <a href={file.path} download={file.name} className="admin-btn-secondary">
              <AdminIcon name="download" className="size-4" />
              Download
            </a>
            {manage ? (
              <>
                <button
                  type="button"
                  className="admin-btn-secondary"
                  disabled={off}
                  onClick={() => replaceInput.current?.click()}
                >
                  <AdminIcon name="refresh" className="size-4" />
                  Replace
                </button>
                <input
                  ref={replaceInput}
                  type="file"
                  accept={file.kind === 'image' ? IMAGE_TYPES.join(',') : VIDEO_TYPES.join(',')}
                  hidden
                  onChange={(e) => {
                    replace(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  className="admin-btn-primary"
                  disabled={off || !changed || !name.trim()}
                  onClick={save}
                >
                  {saving ? 'Saving…' : 'Save'}
                </button>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </dialog>
  );
}
