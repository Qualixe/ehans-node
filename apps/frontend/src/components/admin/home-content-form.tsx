'use client';

import { type GridBanner, HOME_LIMITS, type HeroSlide, type HomeContent } from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { saveHomeContent, uploadContentImage } from '@/app/admin/(panel)/home-content/actions';
import { FormErrors } from './feedback';
import { AdminIcon } from './icon';

const small =
  'grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-ink-700 hover:text-fg disabled:opacity-30';
const fileInput =
  'admin-input file:mr-3 file:rounded-md file:border-0 file:bg-ink-700 file:px-3 file:py-1 file:text-slate-200';

export function move<T>(list: T[], i: number, by: -1 | 1): T[] {
  const next = [...list];
  const j = i + by;
  if (j < 0 || j >= next.length) return list;
  [next[i], next[j]] = [next[j]!, next[i]!];
  return next;
}

/** An image field: preview + upload (the path is kept in the form state until Save). */
export function ImagePick({
  label,
  value,
  onChange,
  optional,
  readOnly,
  onError,
  emptyText = 'same as desktop',
  clearTitle = 'Use the desktop image',
}: {
  label: string;
  value: string | null;
  onChange: (path: string | null) => void;
  optional?: boolean;
  readOnly: boolean;
  onError: (errors: string[]) => void;
  /** shown in the empty preview of an optional image */
  emptyText?: string;
  /** the ✕ button's title (optional images) */
  clearTitle?: string;
}) {
  const [uploading, setUploading] = useState(false);
  return (
    <div>
      <p className="admin-label">{label}</p>
      <div className="flex items-center gap-3">
        {value ? (
          <img
            src={value}
            alt=""
            className="h-14 w-24 shrink-0 rounded-lg object-cover ring-1 ring-ink-600"
          />
        ) : (
          <span className="grid h-14 w-24 shrink-0 place-items-center rounded-lg text-xs text-slate-500 ring-1 ring-dashed ring-ink-600">
            {optional ? emptyText : 'no image'}
          </span>
        )}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={readOnly || uploading}
          aria-label={label}
          className={fileInput}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            setUploading(true);
            const form = new FormData();
            form.set('image', file);
            const result = await uploadContentImage(form);
            setUploading(false);
            e.target.value = '';
            if ('errors' in result) onError(result.errors);
            else onChange(result.path);
          }}
        />
        {optional && value && !readOnly ? (
          <button type="button" className={small} title={clearTitle} onClick={() => onChange(null)}>
            <AdminIcon name="x" className="size-4" />
          </button>
        ) : null}
      </div>
      {uploading ? <p className="mt-1 text-xs text-slate-400">Uploading…</p> : null}
    </div>
  );
}

/** Content → Home banners and Featured collections. */
export function HomeContentForm({
  initial,
  collections,
  readOnly,
}: {
  initial: HomeContent;
  collections: { slug: string; name: string }[];
  readOnly: boolean;
}) {
  const router = useRouter();
  const [slides, setSlides] = useState<HeroSlide[]>(initial.heroSlides);
  const [banners, setBanners] = useState<GridBanner[]>(initial.gridBanners);
  const [featured, setFeatured] = useState(initial.featured);
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [saving, startSaving] = useTransition();

  const setSlide = (i: number, patch: Partial<HeroSlide>) =>
    setSlides((list) => list.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const setBanner = (i: number, patch: Partial<GridBanner>) =>
    setBanners((list) => list.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  const blankImage = slides.some((s) => !s.desktop) || banners.some((b) => !b.desktop);

  const save = () => {
    setErrors([]);
    setSaved(false);
    if (blankImage) {
      setErrors(['Upload an image for every slide and banner (or remove the empty ones).']);
      return;
    }
    startSaving(async () => {
      const result = await saveHomeContent({ heroSlides: slides, gridBanners: banners, featured });
      if (!result.ok) setErrors(result.errors);
      else {
        setSaved(true);
        router.refresh();
      }
    });
  };

  return (
    <div className="space-y-6">
      <FormErrors errors={errors} />
      <section className="admin-card space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-fg">Hero slides</h2>
            <p className="text-sm text-slate-400">
              The big slider at the top. Wide images (about 1920 × 700) work best; a phone image is
              optional.
            </p>
          </div>
          {!readOnly && slides.length < HOME_LIMITS.heroSlides ? (
            <button
              type="button"
              className="admin-btn-secondary text-xs"
              onClick={() =>
                setSlides((l) => [
                  ...l,
                  { desktop: '', mobile: null, heading: '', href: '/collections' },
                ])
              }
            >
              <AdminIcon name="plus" className="size-4" /> Add slide
            </button>
          ) : null}
        </div>
        {slides.map((s, i) => (
          <div key={i} className="grid gap-4 rounded-xl p-4 ring-1 ring-ink-600 lg:grid-cols-2">
            <div className="space-y-3">
              <ImagePick
                label={`Slide ${i + 1} · desktop image *`}
                value={s.desktop || null}
                onChange={(p) => setSlide(i, { desktop: p ?? '' })}
                readOnly={readOnly}
                onError={setErrors}
              />
              <ImagePick
                label="Phone image"
                value={s.mobile}
                optional
                onChange={(p) => setSlide(i, { mobile: p })}
                readOnly={readOnly}
                onError={setErrors}
              />
            </div>
            <div className="space-y-3">
              <div>
                <label className="admin-label" htmlFor={`slide-heading-${i}`}>
                  Heading
                </label>
                <input
                  id={`slide-heading-${i}`}
                  value={s.heading}
                  maxLength={120}
                  disabled={readOnly}
                  onChange={(e) => setSlide(i, { heading: e.target.value })}
                  className="admin-input"
                />
              </div>
              <div>
                <label className="admin-label" htmlFor={`slide-href-${i}`}>
                  Link *
                </label>
                <input
                  id={`slide-href-${i}`}
                  value={s.href}
                  maxLength={300}
                  disabled={readOnly}
                  onChange={(e) => setSlide(i, { href: e.target.value })}
                  className="admin-input font-mono text-xs"
                  placeholder="/collections/baby-care"
                />
              </div>
              {readOnly ? null : (
                <div className="flex gap-1">
                  <button
                    type="button"
                    className={small}
                    disabled={i === 0}
                    title="Move up"
                    onClick={() => setSlides((l) => move(l, i, -1))}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className={small}
                    disabled={i === slides.length - 1}
                    title="Move down"
                    onClick={() => setSlides((l) => move(l, i, 1))}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className={small}
                    disabled={slides.length === 1}
                    title="Remove slide"
                    onClick={() => setSlides((l) => l.filter((_, j) => j !== i))}
                  >
                    <AdminIcon name="trash" className="size-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </section>

      <section className="admin-card space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-fg">Grid banners</h2>
            <p className="text-sm text-slate-400">Up to three banners under the category row.</p>
          </div>
          {!readOnly && banners.length < HOME_LIMITS.gridBanners ? (
            <button
              type="button"
              className="admin-btn-secondary text-xs"
              onClick={() =>
                setBanners((l) => [
                  ...l,
                  { desktop: '', mobile: null, title: '', text: '', href: '/collections' },
                ])
              }
            >
              <AdminIcon name="plus" className="size-4" /> Add banner
            </button>
          ) : null}
        </div>
        {banners.length ? null : (
          <p className="text-sm text-slate-500">No banners: the section is hidden.</p>
        )}
        {banners.map((b, i) => (
          <div key={i} className="grid gap-4 rounded-xl p-4 ring-1 ring-ink-600 lg:grid-cols-2">
            <div className="space-y-3">
              <ImagePick
                label={`Banner ${i + 1} · image *`}
                value={b.desktop || null}
                onChange={(p) => setBanner(i, { desktop: p ?? '' })}
                readOnly={readOnly}
                onError={setErrors}
              />
              <ImagePick
                label="Phone image"
                value={b.mobile}
                optional
                onChange={(p) => setBanner(i, { mobile: p })}
                readOnly={readOnly}
                onError={setErrors}
              />
            </div>
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="admin-label" htmlFor={`banner-title-${i}`}>
                    Title *
                  </label>
                  <input
                    id={`banner-title-${i}`}
                    value={b.title}
                    maxLength={80}
                    disabled={readOnly}
                    onChange={(e) => setBanner(i, { title: e.target.value })}
                    className="admin-input"
                  />
                </div>
                <div>
                  <label className="admin-label" htmlFor={`banner-href-${i}`}>
                    Link *
                  </label>
                  <input
                    id={`banner-href-${i}`}
                    value={b.href}
                    maxLength={300}
                    disabled={readOnly}
                    onChange={(e) => setBanner(i, { href: e.target.value })}
                    className="admin-input font-mono text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="admin-label" htmlFor={`banner-text-${i}`}>
                  Text
                </label>
                <input
                  id={`banner-text-${i}`}
                  value={b.text}
                  maxLength={120}
                  disabled={readOnly}
                  onChange={(e) => setBanner(i, { text: e.target.value })}
                  className="admin-input"
                />
              </div>
              {readOnly ? null : (
                <div className="flex gap-1">
                  <button
                    type="button"
                    className={small}
                    disabled={i === 0}
                    title="Move up"
                    onClick={() => setBanners((l) => move(l, i, -1))}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className={small}
                    disabled={i === banners.length - 1}
                    title="Move down"
                    onClick={() => setBanners((l) => move(l, i, 1))}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className={small}
                    title="Remove banner"
                    onClick={() => setBanners((l) => l.filter((_, j) => j !== i))}
                  >
                    <AdminIcon name="trash" className="size-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </section>

      <section id="featured" className="admin-card space-y-4 p-6">
        <div>
          <h2 className="font-bold text-fg">Featured collection</h2>
          <p className="text-sm text-slate-400">
            The product grid under the banners, in the collection&rsquo;s own order (set the order
            under Products → Categories). The row of round category pictures is set under Categories
            → Home tile.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="admin-label" htmlFor="featured-collection">
              Collection *
            </label>
            <select
              id="featured-collection"
              value={featured.collection}
              disabled={readOnly}
              onChange={(e) => setFeatured((f) => ({ ...f, collection: e.target.value }))}
              className="admin-input"
            >
              {collections.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="admin-label" htmlFor="featured-title">
              Section title *
            </label>
            <input
              id="featured-title"
              value={featured.title}
              maxLength={80}
              disabled={readOnly}
              onChange={(e) => setFeatured((f) => ({ ...f, title: e.target.value }))}
              className="admin-input"
            />
          </div>
        </div>
      </section>

      {readOnly ? null : (
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="admin-btn-primary py-2.5"
            onClick={save}
            aria-busy={saving}
            disabled={saving}
          >
            {saving ? 'Saving…' : 'Save home page'}
          </button>
          {saved ? (
            <span className="text-sm text-emerald-400">Saved. The home page shows it now.</span>
          ) : null}
        </div>
      )}
    </div>
  );
}
