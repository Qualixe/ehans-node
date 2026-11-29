'use client';

import { FOOTER_LIMITS, type FooterContent, type FooterLink } from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { saveFooter } from '@/app/admin/(panel)/home-content/actions';
import { FormErrors } from './feedback';
import { AdminIcon } from './icon';

const small =
  'grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-ink-700 hover:text-fg disabled:opacity-30';

/** Content → Footer: the text under the logo and the three link columns. */
export function FooterForm({ initial, readOnly }: { initial: FooterContent; readOnly: boolean }) {
  const router = useRouter();
  const [aboutText, setAboutText] = useState(initial.aboutText);
  const [columns, setColumns] = useState(initial.columns);
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [saving, startSaving] = useTransition();

  const setColumn = (
    c: number,
    change: (col: FooterContent['columns'][number]) => FooterContent['columns'][number],
  ) =>
    setColumns(
      (cols) => cols.map((col, i) => (i === c ? change(col) : col)) as FooterContent['columns'],
    );
  const setLink = (c: number, l: number, patch: Partial<FooterLink>) =>
    setColumn(c, (col) => ({
      ...col,
      links: col.links.map((x, i) => (i === l ? { ...x, ...patch } : x)),
    }));
  const moveLink = (c: number, l: number, by: -1 | 1) =>
    setColumn(c, (col) => {
      const links = [...col.links];
      const j = l + by;
      if (j < 0 || j >= links.length) return col;
      [links[l], links[j]] = [links[j]!, links[l]!];
      return { ...col, links };
    });

  const save = () => {
    setErrors([]);
    setSaved(false);
    startSaving(async () => {
      const result = await saveFooter({ aboutText, columns });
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
      <section className="admin-card space-y-3 p-6">
        <label htmlFor="aboutText" className="font-bold text-fg">
          Text under the logo
        </label>
        <textarea
          id="aboutText"
          rows={3}
          maxLength={400}
          value={aboutText}
          disabled={readOnly}
          onChange={(e) => setAboutText(e.target.value)}
          className="admin-input"
        />
        <p className="text-xs text-slate-500">
          The “Get In Touch” column (address, phone, email) comes from Settings → Store settings.
        </p>
      </section>

      <div className="grid gap-6 xl:grid-cols-3">
        {columns.map((col, c) => (
          <section key={c} className="admin-card space-y-3 p-5">
            <div>
              <label className="admin-label" htmlFor={`col-title-${c}`}>
                Column {c + 1} title
              </label>
              <input
                id={`col-title-${c}`}
                value={col.title}
                maxLength={40}
                disabled={readOnly}
                onChange={(e) => setColumn(c, (x) => ({ ...x, title: e.target.value }))}
                className="admin-input font-semibold"
              />
            </div>
            {col.links.map((link, l) => (
              <div key={l} className="space-y-1.5 rounded-lg p-3 ring-1 ring-ink-600">
                <input
                  value={link.label}
                  maxLength={FOOTER_LIMITS.label}
                  disabled={readOnly}
                  onChange={(e) => setLink(c, l, { label: e.target.value })}
                  className="admin-input"
                  placeholder="Label"
                  aria-label={`Column ${c + 1} link ${l + 1} label`}
                />
                <input
                  value={link.href}
                  maxLength={300}
                  disabled={readOnly}
                  onChange={(e) => setLink(c, l, { href: e.target.value })}
                  className="admin-input font-mono text-xs"
                  placeholder="/collections/baby-care"
                  aria-label={`Column ${c + 1} link ${l + 1} address`}
                />
                {readOnly ? null : (
                  <div className="flex gap-1">
                    <button
                      type="button"
                      className={small}
                      disabled={l === 0}
                      title="Move up"
                      onClick={() => moveLink(c, l, -1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className={small}
                      disabled={l === col.links.length - 1}
                      title="Move down"
                      onClick={() => moveLink(c, l, 1)}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className={small}
                      title="Remove link"
                      onClick={() =>
                        setColumn(c, (x) => ({ ...x, links: x.links.filter((_, i) => i !== l) }))
                      }
                    >
                      <AdminIcon name="trash" className="size-4" />
                    </button>
                  </div>
                )}
              </div>
            ))}
            {!readOnly && col.links.length < FOOTER_LIMITS.links ? (
              <button
                type="button"
                className="admin-btn-secondary text-xs"
                onClick={() =>
                  setColumn(c, (x) => ({ ...x, links: [...x.links, { label: '', href: '/' }] }))
                }
              >
                <AdminIcon name="plus" className="size-4" /> Add link
              </button>
            ) : null}
          </section>
        ))}
      </div>

      {readOnly ? null : (
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="admin-btn-primary py-2.5"
            onClick={save}
            aria-busy={saving}
            disabled={saving}
          >
            {saving ? 'Saving…' : 'Save footer'}
          </button>
          {saved ? (
            <span className="text-sm text-emerald-400">Saved. The footer shows it now.</span>
          ) : null}
        </div>
      )}
    </div>
  );
}
