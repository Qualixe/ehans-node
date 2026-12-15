'use client';

import { MENU_LIMITS, type MenuGroup, type MenuLink, type StoreMenu } from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition } from 'react';
import { saveStoreMenu, uploadContentImage } from '@/app/admin/(panel)/home-content/actions';
import { FormErrors } from './feedback';
import { AdminIcon } from './icon';
import { reorder, SortableRow } from './sortable-row';

const LIST_ID = 'menu-collections';

type Collection = { slug: string; name: string };

/** Small square picture in the row: click to upload / replace, × to remove. */
function ThumbPick({
  value,
  label,
  readOnly,
  onChange,
  onError,
}: {
  value: string | null;
  label: string;
  readOnly: boolean;
  onChange: (path: string | null) => void;
  onError: (errors: string[]) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  return (
    <span className="group relative shrink-0">
      <button
        type="button"
        disabled={readOnly || uploading}
        title={value ? 'Change picture' : 'Add picture'}
        aria-label={`${label}: ${value ? 'change' : 'add'} picture`}
        onClick={() => file.current?.click()}
        className={`grid size-9 place-items-center overflow-hidden rounded-md text-slate-500 ${
          value ? 'ring-1 ring-ink-600' : 'border border-dashed border-ink-600 hover:text-fg'
        }`}
      >
        {uploading ? (
          <span className="text-[10px]">…</span>
        ) : value ? (
          <img src={value} alt="" className="size-full object-cover" />
        ) : (
          <AdminIcon name="image" className="size-4" />
        )}
      </button>
      <input
        ref={file}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          setUploading(true);
          const form = new FormData();
          form.set('image', f);
          const result = await uploadContentImage(form);
          setUploading(false);
          if ('errors' in result) onError(result.errors);
          else onChange(result.path);
        }}
      />
      {value && !readOnly ? (
        <button
          type="button"
          title="Remove the picture"
          aria-label={`${label}: remove picture`}
          onClick={() => onChange(null)}
          className="absolute -top-1.5 -right-1.5 hidden size-4 place-items-center rounded-full bg-ink-700 text-[10px] leading-none text-fg ring-1 ring-ink-600 group-hover:grid"
        >
          ×
        </button>
      ) : null}
    </span>
  );
}

/**
 * Name + link of a menu entry. The link box suggests the collections; picking one fills an
 * empty name with the collection's name.
 */
function LinkFields({
  link,
  label,
  collections,
  readOnly,
  onChange,
}: {
  link: { label: string; href: string };
  /** what the row is, for screen readers ("Header link 2") */
  label: string;
  collections: Collection[];
  readOnly: boolean;
  onChange: (patch: { label?: string; href?: string }) => void;
}) {
  return (
    <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-2">
      <input
        value={link.label}
        maxLength={MENU_LIMITS.label}
        disabled={readOnly}
        onChange={(e) => onChange({ label: e.target.value })}
        className="admin-input"
        placeholder="Name"
        aria-label={`${label} name`}
      />
      <input
        value={link.href}
        maxLength={300}
        disabled={readOnly}
        list={LIST_ID}
        onChange={(e) => {
          const href = e.target.value;
          const picked = collections.find((c) => `/collections/${c.slug}` === href);
          onChange(
            picked && !link.label.trim()
              ? { href, label: picked.name.split(' › ').pop() ?? picked.name }
              : { href },
          );
        }}
        className="admin-input font-mono text-xs"
        placeholder="/collections/baby-care"
        aria-label={`${label} link`}
      />
    </div>
  );
}

/** One search text per line (empty lines dropped on save). */
function TextLines({
  id,
  label,
  hint,
  value,
  max,
  readOnly,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  value: string[];
  max: number;
  readOnly: boolean;
  onChange: (lines: string[]) => void;
}) {
  return (
    <div>
      <label htmlFor={id} className="admin-label">
        {label}
      </label>
      <textarea
        id={id}
        rows={Math.min(Math.max(value.length + 1, 3), max)}
        value={value.join('\n')}
        disabled={readOnly}
        onChange={(e) => onChange(e.target.value.split('\n'))}
        className="admin-input"
      />
      <p className="mt-1 text-xs text-slate-500">
        {hint} One per line, at most {max}.
      </p>
    </div>
  );
}

/** Content → Menu: header links, "All Categories" (and the phone menu), the search box texts. */
export function MenuForm({
  initial,
  collections,
  readOnly,
}: {
  initial: StoreMenu;
  collections: Collection[];
  readOnly: boolean;
}) {
  const router = useRouter();
  const [headerLinks, setHeaderLinks] = useState<MenuLink[]>(initial.headerLinks);
  const [groups, setGroups] = useState<MenuGroup[]>(initial.groups);
  const [searchHints, setSearchHints] = useState(initial.searchHints);
  const [popularSearches, setPopularSearches] = useState(initial.popularSearches);
  const [searchCategories, setSearchCategories] = useState<MenuLink[]>(initial.searchCategories);
  const [open, setOpen] = useState<number | null>(initial.groups.length ? 0 : null);
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [saving, startSaving] = useTransition();

  const patchAt = <T,>(list: T[], i: number, patch: Partial<T>) =>
    list.map((x, j) => (j === i ? { ...x, ...patch } : x));
  const setGroup = (g: number, patch: Partial<MenuGroup>) =>
    setGroups((list) => patchAt(list, g, patch));
  const setSub = (g: number, l: number, patch: Partial<MenuLink>) =>
    setGroups((list) =>
      list.map((x, j) => (j === g ? { ...x, links: patchAt(x.links, l, patch) } : x)),
    );

  const moveGroup = (from: number, to: number) => {
    const openGroup = open === null ? null : groups[open];
    const next = reorder(groups, from, to);
    setGroups(next);
    if (openGroup) setOpen(next.indexOf(openGroup));
  };

  const save = () => {
    setErrors([]);
    setSaved(false);
    const lines = (list: string[]) => list.map((t) => t.trim()).filter(Boolean);
    const value: StoreMenu = {
      headerLinks,
      groups,
      searchHints: lines(searchHints),
      popularSearches: lines(popularSearches),
      searchCategories,
    };
    startSaving(async () => {
      const result = await saveStoreMenu(value);
      if (!result.ok) setErrors(result.errors);
      else {
        setSearchHints(value.searchHints);
        setPopularSearches(value.popularSearches);
        setSaved(true);
        router.refresh();
      }
    });
  };

  return (
    <div className="space-y-6">
      <datalist id={LIST_ID}>
        {collections.map((c) => (
          <option key={c.slug} value={`/collections/${c.slug}`}>
            {c.name}
          </option>
        ))}
      </datalist>
      <FormErrors errors={errors} />

      <section className="admin-card space-y-3 p-6">
        <div>
          <h2 className="font-bold text-fg">Header links</h2>
          <p className="text-xs text-slate-500">
            The links next to “All Categories” at the top of every page (computers and tablets).
          </p>
        </div>
        <div className="space-y-2">
          {headerLinks.map((link, i) => (
            <SortableRow
              key={i}
              list="header"
              index={i}
              count={headerLinks.length}
              what="link"
              readOnly={readOnly}
              onMove={(from, to) => setHeaderLinks((list) => reorder(list, from, to))}
              onRemove={() => setHeaderLinks((list) => list.filter((_, j) => j !== i))}
            >
              <LinkFields
                link={link}
                label={`Header link ${i + 1}`}
                collections={collections}
                readOnly={readOnly}
                onChange={(patch) => setHeaderLinks((list) => patchAt(list, i, patch))}
              />
            </SortableRow>
          ))}
        </div>
        {!readOnly && headerLinks.length < MENU_LIMITS.headerLinks ? (
          <button
            type="button"
            className="admin-btn-secondary text-xs"
            onClick={() => setHeaderLinks((list) => [...list, { label: '', href: '' }])}
          >
            <AdminIcon name="plus" className="size-4" /> Add link
          </button>
        ) : null}
      </section>

      <section className="admin-card space-y-3 p-6">
        <div>
          <h2 className="font-bold text-fg">All Categories</h2>
          <p className="text-xs text-slate-500">
            The “All Categories” menu and the phone menu. Drag ⋮⋮ to reorder; the picture is the
            group&apos;s tab and big picture, a sub-category&apos;s picture shows in the phone menu.
          </p>
        </div>
        <div className="space-y-2">
          {groups.map((g, gi) => (
            <div key={gi} className="space-y-2">
              <SortableRow
                list="groups"
                index={gi}
                count={groups.length}
                what="group"
                readOnly={readOnly}
                onMove={moveGroup}
                onRemove={() => {
                  setGroups((list) => list.filter((_, j) => j !== gi));
                  setOpen(null);
                }}
              >
                <ThumbPick
                  value={g.image}
                  label={`Group ${gi + 1}`}
                  readOnly={readOnly}
                  onError={setErrors}
                  onChange={(image) => setGroup(gi, { image })}
                />
                <LinkFields
                  link={{ label: g.title, href: g.href }}
                  label={`Group ${gi + 1}`}
                  collections={collections}
                  readOnly={readOnly}
                  onChange={(patch) =>
                    setGroup(gi, {
                      ...(patch.label !== undefined ? { title: patch.label } : {}),
                      ...(patch.href !== undefined ? { href: patch.href } : {}),
                    })
                  }
                />
                <button
                  type="button"
                  className="shrink-0 rounded-lg px-2 py-1.5 text-xs whitespace-nowrap text-slate-400 hover:bg-ink-700 hover:text-fg"
                  aria-expanded={open === gi}
                  title={open === gi ? 'Hide sub-categories' : 'Show sub-categories'}
                  onClick={() => setOpen(open === gi ? null : gi)}
                >
                  {g.links.length} sub {open === gi ? '▴' : '▾'}
                </button>
              </SortableRow>
              {open === gi ? (
                <div className="ml-7 space-y-2 border-l-2 border-ink-600 pl-3">
                  {g.links.map((l, li) => (
                    <SortableRow
                      key={li}
                      list={`group-${gi}`}
                      index={li}
                      count={g.links.length}
                      what="sub-category"
                      readOnly={readOnly}
                      onMove={(from, to) => setGroup(gi, { links: reorder(g.links, from, to) })}
                      onRemove={() => setGroup(gi, { links: g.links.filter((_, j) => j !== li) })}
                    >
                      <ThumbPick
                        value={l.image ?? null}
                        label={`Group ${gi + 1} sub-category ${li + 1} (phone menu)`}
                        readOnly={readOnly}
                        onError={setErrors}
                        onChange={(image) => setSub(gi, li, { image })}
                      />
                      <LinkFields
                        link={l}
                        label={`Group ${gi + 1} sub-category ${li + 1}`}
                        collections={collections}
                        readOnly={readOnly}
                        onChange={(patch) => setSub(gi, li, patch)}
                      />
                    </SortableRow>
                  ))}
                  {!readOnly && g.links.length < MENU_LIMITS.links ? (
                    <button
                      type="button"
                      className="admin-btn-secondary text-xs"
                      onClick={() =>
                        setGroup(gi, { links: [...g.links, { label: '', href: '', image: null }] })
                      }
                    >
                      <AdminIcon name="plus" className="size-4" /> Add sub-category
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ))}
        </div>
        {!readOnly && groups.length < MENU_LIMITS.groups ? (
          <button
            type="button"
            className="admin-btn-secondary text-xs"
            onClick={() => {
              setGroups((list) => [...list, { title: '', href: '', image: null, links: [] }]);
              setOpen(groups.length);
            }}
          >
            <AdminIcon name="plus" className="size-4" /> Add group
          </button>
        ) : null}
      </section>

      <section className="admin-card space-y-4 p-6">
        <div>
          <h2 className="font-bold text-fg">Search box</h2>
          <p className="text-xs text-slate-500">
            The texts in the header search box and the search pop-up.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <TextLines
            id="searchHints"
            label="Search box texts"
            hint="Shown in turn inside the search box (“Search For Kitchen Tools”)."
            value={searchHints}
            max={MENU_LIMITS.searchHints}
            readOnly={readOnly}
            onChange={setSearchHints}
          />
          <TextLines
            id="popularSearches"
            label="Popular searches"
            hint="Buttons under “Popular searches” in the search pop-up."
            value={popularSearches}
            max={MENU_LIMITS.popularSearches}
            readOnly={readOnly}
            onChange={setPopularSearches}
          />
        </div>
        <p className="admin-label">Shop by category (search pop-up)</p>
        <div className="space-y-2">
          {searchCategories.map((c, i) => (
            <SortableRow
              key={i}
              list="search"
              index={i}
              count={searchCategories.length}
              what="category"
              readOnly={readOnly}
              onMove={(from, to) => setSearchCategories((list) => reorder(list, from, to))}
              onRemove={() => setSearchCategories((list) => list.filter((_, j) => j !== i))}
            >
              <ThumbPick
                value={c.image ?? null}
                label={`Search category ${i + 1}`}
                readOnly={readOnly}
                onError={setErrors}
                onChange={(image) => setSearchCategories((list) => patchAt(list, i, { image }))}
              />
              <LinkFields
                link={c}
                label={`Search category ${i + 1}`}
                collections={collections}
                readOnly={readOnly}
                onChange={(patch) => setSearchCategories((list) => patchAt(list, i, patch))}
              />
            </SortableRow>
          ))}
        </div>
        {!readOnly && searchCategories.length < MENU_LIMITS.searchCategories ? (
          <button
            type="button"
            className="admin-btn-secondary text-xs"
            onClick={() =>
              setSearchCategories((list) => [...list, { label: '', href: '', image: null }])
            }
          >
            <AdminIcon name="plus" className="size-4" /> Add category
          </button>
        ) : null}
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
            {saving ? 'Saving…' : 'Save menu'}
          </button>
          {saved ? (
            <span className="text-sm text-emerald-400">
              Saved. The store shows the new menu now.
            </span>
          ) : null}
        </div>
      )}
    </div>
  );
}
