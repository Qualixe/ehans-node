'use client';

import { MENU_LIMITS, type MenuGroup, type MenuLink, type StoreMenu } from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { saveStoreMenu } from '@/app/admin/(panel)/home-content/actions';
import { FormErrors } from './feedback';
import { ImagePick, move } from './home-content-form';
import { AdminIcon } from './icon';

const small =
  'grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-ink-700 hover:text-fg disabled:opacity-30';
const LIST_ID = 'menu-collections';

type Collection = { slug: string; name: string };

/** ↑ ↓ ✕ for one row of a list. */
function RowTools({
  index,
  count,
  what,
  onMove,
  onRemove,
}: {
  index: number;
  count: number;
  what: string;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
}) {
  return (
    <div className="flex shrink-0 gap-1">
      <button
        type="button"
        className={small}
        disabled={index === 0}
        title="Move up"
        onClick={() => onMove(-1)}
      >
        ↑
      </button>
      <button
        type="button"
        className={small}
        disabled={index === count - 1}
        title="Move down"
        onClick={() => onMove(1)}
      >
        ↓
      </button>
      <button type="button" className={small} title={`Remove ${what}`} onClick={onRemove}>
        <AdminIcon name="trash" className="size-4" />
      </button>
    </div>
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
    <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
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
        {headerLinks.map((link, i) => (
          <div key={i} className="flex items-center gap-2">
            <LinkFields
              link={link}
              label={`Header link ${i + 1}`}
              collections={collections}
              readOnly={readOnly}
              onChange={(patch) => setHeaderLinks((list) => patchAt(list, i, patch))}
            />
            {readOnly ? null : (
              <RowTools
                index={i}
                count={headerLinks.length}
                what="link"
                onMove={(by) => setHeaderLinks((list) => move(list, i, by))}
                onRemove={() => setHeaderLinks((list) => list.filter((_, j) => j !== i))}
              />
            )}
          </div>
        ))}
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
            The “All Categories” menu and the phone menu. Each group has a picture (its tab and the
            big picture on the right) and its sub-categories.
          </p>
        </div>
        {groups.map((g, gi) => (
          <div key={gi} className="rounded-lg ring-1 ring-ink-600">
            <div className="flex items-center gap-2 p-3">
              <button
                type="button"
                className="flex min-w-0 flex-1 items-center gap-3 text-left"
                aria-expanded={open === gi}
                onClick={() => setOpen(open === gi ? null : gi)}
              >
                {g.image ? (
                  <img src={g.image} alt="" className="size-9 shrink-0 rounded-md object-cover" />
                ) : (
                  <span className="size-9 shrink-0 rounded-md border border-dashed border-ink-600" />
                )}
                <span className="min-w-0 flex-1 truncate font-semibold text-fg">
                  {g.title || 'New group'}
                </span>
                <span className="shrink-0 text-xs text-slate-500">
                  {g.links.length} sub-categor{g.links.length === 1 ? 'y' : 'ies'}{' '}
                  {open === gi ? '▴' : '▾'}
                </span>
              </button>
              {readOnly ? null : (
                <RowTools
                  index={gi}
                  count={groups.length}
                  what="group"
                  onMove={(by) => {
                    setGroups((list) => move(list, gi, by));
                    if (open === gi) setOpen(gi + by);
                  }}
                  onRemove={() => {
                    setGroups((list) => list.filter((_, j) => j !== gi));
                    setOpen(null);
                  }}
                />
              )}
            </div>
            {open === gi ? (
              <div className="space-y-3 border-t border-ink-600 p-3">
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
                <ImagePick
                  label="Group picture"
                  value={g.image}
                  optional
                  emptyText="no picture"
                  clearTitle="Remove the picture"
                  readOnly={readOnly}
                  onError={setErrors}
                  onChange={(image) => setGroup(gi, { image })}
                />
                <p className="admin-label">Sub-categories</p>
                {g.links.map((l, li) => (
                  <div key={li} className="space-y-2 rounded-lg bg-ink-800/40 p-2">
                    <div className="flex items-center gap-2">
                      <LinkFields
                        link={l}
                        label={`Group ${gi + 1} sub-category ${li + 1}`}
                        collections={collections}
                        readOnly={readOnly}
                        onChange={(patch) => setSub(gi, li, patch)}
                      />
                      {readOnly ? null : (
                        <RowTools
                          index={li}
                          count={g.links.length}
                          what="sub-category"
                          onMove={(by) => setGroup(gi, { links: move(g.links, li, by) })}
                          onRemove={() =>
                            setGroup(gi, { links: g.links.filter((_, j) => j !== li) })
                          }
                        />
                      )}
                    </div>
                    <ImagePick
                      label="Picture (phone menu)"
                      value={l.image ?? null}
                      optional
                      emptyText="no picture"
                      clearTitle="Remove the picture"
                      readOnly={readOnly}
                      onError={setErrors}
                      onChange={(image) => setSub(gi, li, { image })}
                    />
                  </div>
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
        {searchCategories.map((c, i) => (
          <div key={i} className="space-y-2 rounded-lg p-2 ring-1 ring-ink-600">
            <div className="flex items-center gap-2">
              <LinkFields
                link={c}
                label={`Search category ${i + 1}`}
                collections={collections}
                readOnly={readOnly}
                onChange={(patch) => setSearchCategories((list) => patchAt(list, i, patch))}
              />
              {readOnly ? null : (
                <RowTools
                  index={i}
                  count={searchCategories.length}
                  what="category"
                  onMove={(by) => setSearchCategories((list) => move(list, i, by))}
                  onRemove={() => setSearchCategories((list) => list.filter((_, j) => j !== i))}
                />
              )}
            </div>
            <ImagePick
              label="Picture"
              value={c.image ?? null}
              optional
              emptyText="no picture"
              clearTitle="Remove the picture"
              readOnly={readOnly}
              onError={setErrors}
              onChange={(image) => setSearchCategories((list) => patchAt(list, i, { image }))}
            />
          </div>
        ))}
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
