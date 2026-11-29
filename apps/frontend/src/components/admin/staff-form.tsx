'use client';

import {
  ADMIN_PASSWORD_MIN,
  ADMIN_SECTION_INFO,
  ADMIN_SECTIONS,
  type AccessLevel,
  type AdminSection,
  type StaffMember,
} from '@ehans/shared';
import Link from 'next/link';
import { useActionState, useState } from 'react';
import type { StaffFormState } from '@/app/admin/(panel)/staff/actions';
import { FormErrors } from './feedback';
import { submitKeepingValues } from '@/lib/admin/submit-keeping-values';

type Level = AccessLevel | 'none';
const LEVELS: [Level, string][] = [
  ['none', 'No access'],
  ['view', 'View'],
  ['manage', 'Manage'],
];

/** Settings → Staff & permissions: add / edit a staff member and their section access. */
export function StaffForm({
  member,
  action,
}: {
  member: StaffMember | null;
  action: (prev: StaffFormState, form: FormData) => Promise<StaffFormState>;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [levels, setLevels] = useState<Record<AdminSection, Level>>(
    () =>
      Object.fromEntries(
        ADMIN_SECTIONS.map((s) => [s, member?.permissions[s] ?? 'none']),
      ) as Record<AdminSection, Level>,
  );
  const editing = member !== null;
  const setAll = (level: Level) =>
    setLevels(
      Object.fromEntries(ADMIN_SECTIONS.map((s) => [s, level])) as Record<AdminSection, Level>,
    );

  return (
    <>
      <FormErrors errors={state.errors} />
      <form
        action={formAction}
        onSubmit={submitKeepingValues(formAction)}
        className="grid gap-6 xl:grid-cols-12"
      >
        <fieldset disabled={pending} className="contents">
          <section className="admin-card space-y-4 p-6 xl:col-span-4 xl:self-start">
            <h2 className="font-bold text-fg">Account</h2>
            <div>
              <label htmlFor="name" className="admin-label">
                Name *
              </label>
              <input
                id="name"
                name="name"
                defaultValue={member?.name}
                required
                maxLength={100}
                className="admin-input"
              />
            </div>
            <div>
              <label htmlFor="email" className="admin-label">
                Email *
              </label>
              <input
                id="email"
                name="email"
                type="email"
                defaultValue={member?.email ?? ''}
                required
                maxLength={254}
                autoComplete="off"
                className="admin-input"
              />
              <p className="mt-1 text-xs text-slate-500">They sign in at /admin with this email.</p>
            </div>
            <div>
              <label htmlFor="password" className="admin-label">
                {editing ? 'New password' : 'Password *'}
              </label>
              <input
                id="password"
                name="password"
                type="password"
                required={!editing}
                minLength={ADMIN_PASSWORD_MIN}
                maxLength={200}
                autoComplete="new-password"
                className="admin-input"
                placeholder={editing ? 'Leave empty to keep' : undefined}
              />
            </div>
            <div>
              <label htmlFor="passwordConfirm" className="admin-label">
                Repeat password
              </label>
              <input
                id="passwordConfirm"
                name="passwordConfirm"
                type="password"
                minLength={ADMIN_PASSWORD_MIN}
                maxLength={200}
                autoComplete="new-password"
                className="admin-input"
              />
              <p className="mt-1 text-xs text-slate-500">
                At least {ADMIN_PASSWORD_MIN} characters.
                {editing ? ' A new password signs them out of every device.' : ''}
              </p>
            </div>
          </section>

          <section className="admin-card overflow-hidden xl:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-700 p-6">
              <div>
                <h2 className="font-bold text-fg">Permissions</h2>
                <p className="mt-1 text-sm text-slate-400">
                  View = read only. Manage = can add, edit and delete. Staff never see Staff &amp;
                  permissions.
                </p>
              </div>
              <div className="flex gap-2 text-xs">
                <button
                  type="button"
                  className="admin-btn-secondary"
                  onClick={() => setAll('view')}
                >
                  All view
                </button>
                <button
                  type="button"
                  className="admin-btn-secondary"
                  onClick={() => setAll('manage')}
                >
                  All manage
                </button>
                <button
                  type="button"
                  className="admin-btn-secondary"
                  onClick={() => setAll('none')}
                >
                  Clear
                </button>
              </div>
            </div>
            <div className="divide-y divide-ink-700">
              {ADMIN_SECTIONS.map((section) => (
                <div
                  key={section}
                  className="flex flex-wrap items-center justify-between gap-3 px-6 py-3"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-fg">{ADMIN_SECTION_INFO[section].label}</p>
                    <p className="text-xs text-slate-500">
                      {ADMIN_SECTION_INFO[section].description}
                    </p>
                  </div>
                  <div
                    className="inline-flex rounded-lg bg-ink-800 p-0.5 text-xs"
                    role="radiogroup"
                    aria-label={ADMIN_SECTION_INFO[section].label}
                  >
                    {LEVELS.map(([level, label]) => (
                      <label
                        key={level}
                        className={`cursor-pointer rounded-md px-3 py-1 font-semibold ${levels[section] === level ? 'bg-white text-fg shadow dark:bg-ink-600' : 'text-slate-400'}`}
                      >
                        <input
                          type="radio"
                          name={`perm_${section}`}
                          value={level}
                          checked={levels[section] === level}
                          onChange={() => setLevels((l) => ({ ...l, [section]: level }))}
                          className="sr-only"
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className="flex gap-3 border-t border-ink-700 p-6">
              <button type="submit" className="admin-btn-primary py-2.5" aria-busy={pending}>
                {pending ? 'Saving…' : editing ? 'Save staff member' : 'Add staff member'}
              </button>
              <Link href="/admin/staff" className="admin-btn-secondary">
                Cancel
              </Link>
            </div>
          </section>
        </fieldset>
      </form>
    </>
  );
}
