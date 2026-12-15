'use client';

import { FOOTER_LIMITS, type FooterContent, type FooterLink } from '@ehans/shared';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { saveFooter } from '@/app/admin/(panel)/home-content/actions';
import { FormErrors } from './feedback';
import { AdminIcon } from './icon';
import { reorder, SortableRow } from './sortable-row';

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
            <div className="space-y-2">
              {col.links.map((link, l) => (
                <SortableRow
                  key={l}
                  list={`footer-${c}`}
                  index={l}
                  count={col.links.length}
                  what="link"
                  readOnly={readOnly}
                  onMove={(from, to) =>
                    setColumn(c, (x) => ({ ...x, links: reorder(x.links, from, to) }))
                  }
                  onRemove={() =>
                    setColumn(c, (x) => ({ ...x, links: x.links.filter((_, i) => i !== l) }))
                  }
                >
                  <div className="grid min-w-0 flex-1 grid-cols-2 gap-1.5">
                    <input
                      value={link.label}
                      title={link.label}
                      maxLength={FOOTER_LIMITS.label}
                      disabled={readOnly}
                      onChange={(e) => setLink(c, l, { label: e.target.value })}
                      className="admin-input"
                      placeholder="Label"
                      aria-label={`Column ${c + 1} link ${l + 1} label`}
                    />
                    <input
                      value={link.href}
                      title={link.href}
                      maxLength={300}
                      disabled={readOnly}
                      onChange={(e) => setLink(c, l, { href: e.target.value })}
                      className="admin-input font-mono text-xs"
                      placeholder="/collections/baby-care"
                      aria-label={`Column ${c + 1} link ${l + 1} address`}
                    />
                  </div>
                </SortableRow>
              ))}
            </div>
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
