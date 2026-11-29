import { type AdminContentPage, canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { DeleteButton, ReadOnlyNotice } from '@/components/admin/feedback';
import { AdminIcon } from '@/components/admin/icon';
import { PageHeader } from '@/components/admin/ui';
import { timeAgo } from '@/lib/admin/format';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { deletePage, movePage } from './actions';

export const metadata: Metadata = { title: 'Pages' };

const iconBtn =
  'grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-ink-700 hover:text-fg disabled:opacity-30';
/** The menu and footer link to these sections of the Policies page. */
const LINKED = ['shipping', 'refund', 'exchange', 'privacy', 'terms'];

/** Content → Pages: the Policies page's sections, in order; each also at /pages/<slug>. */
export default async function PagesPage() {
  const [user, pages] = await Promise.all([
    getCurrentAdmin(),
    adminApi<AdminContentPage[]>('/pages'),
  ]);
  const manage = canManage(user, 'content');

  return (
    <>
      {manage ? null : <ReadOnlyNotice />}
      <PageHeader
        title="Pages"
        description={
          <>
            Live pages are the sections of the{' '}
            <a
              href="/policies/privacy-policy"
              target="_blank"
              rel="noopener"
              className="admin-link"
            >
              Policies page
            </a>{' '}
            in this order, and each has its own address too.
          </>
        }
      >
        {manage ? (
          <Link href="/admin/pages/new" className="admin-btn-primary">
            <AdminIcon name="plus" className="size-4" /> Add page
          </Link>
        ) : null}
      </PageHeader>

      <div className="admin-card overflow-hidden">
        <ul className="divide-y divide-ink-700">
          {pages.map((p, i) => (
            <li
              key={p.id}
              className={`flex items-center gap-3 px-5 py-3 ${p.isActive ? '' : 'opacity-60'}`}
            >
              <span className="w-6 text-sm font-semibold tabular-nums text-slate-500">
                {String(i + 1).padStart(2, '0')}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-fg">
                  {p.title}
                  {p.isActive ? null : (
                    <span className="ml-2 rounded-full px-2 py-0.5 text-xs font-medium text-slate-400 ring-1 ring-ink-600">
                      Hidden
                    </span>
                  )}
                </p>
                <p className="text-xs text-slate-500">
                  <span className="font-mono">/pages/{p.slug}</span> · edited {timeAgo(p.updatedAt)}
                  {LINKED.includes(p.slug) ? ' · linked from the menu and footer' : ''}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {p.isActive ? (
                  <a
                    href={`/pages/${p.slug}`}
                    target="_blank"
                    rel="noopener"
                    className={iconBtn}
                    title="View"
                  >
                    <AdminIcon name="external" className="size-4" />
                  </a>
                ) : null}
                {manage ? (
                  <>
                    <form action={movePage.bind(null, p.id, 'up')}>
                      <button type="submit" className={iconBtn} disabled={i === 0} title="Move up">
                        ↑
                      </button>
                    </form>
                    <form action={movePage.bind(null, p.id, 'down')}>
                      <button
                        type="submit"
                        className={iconBtn}
                        disabled={i === pages.length - 1}
                        title="Move down"
                      >
                        ↓
                      </button>
                    </form>
                    <Link href={`/admin/pages/${p.id}/edit`} className={iconBtn} title="Edit">
                      <AdminIcon name="edit" className="size-4" />
                    </Link>
                    <DeleteButton
                      action={deletePage.bind(null, p.id)}
                      iconOnly
                      confirm={
                        LINKED.includes(p.slug)
                          ? `Delete “${p.title}”? The menu and footer link to it; hiding it may be better.`
                          : `Delete “${p.title}”?`
                      }
                    />
                  </>
                ) : null}
              </div>
            </li>
          ))}
          {pages.length ? null : (
            <li className="px-5 py-10 text-center text-sm text-slate-500">No pages yet.</li>
          )}
        </ul>
      </div>
    </>
  );
}
