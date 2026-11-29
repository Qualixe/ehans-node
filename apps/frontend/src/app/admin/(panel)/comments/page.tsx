import { type CommentFilter, type CommentsPage, canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { DeleteButton, ReadOnlyNotice } from '@/components/admin/feedback';
import { Pagination } from '@/components/admin/pagination';
import { PageHeader } from '@/components/admin/ui';
import { timeAgo } from '@/lib/admin/format';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { deleteComment, setCommentApproved } from '../blog/actions';

export const metadata: Metadata = { title: 'Comments' };

const TABS: [CommentFilter, string][] = [
  ['pending', 'Waiting'],
  ['approved', 'Approved'],
  ['all', 'All'],
];

const small =
  'rounded-lg px-2.5 py-1 text-xs font-medium text-slate-300 ring-1 ring-ink-600 hover:bg-ink-700';

/** Content → Comments: readers' comments on articles; shown on the blog once approved. */
export default async function CommentsAdminPage({ searchParams }: PageProps<'/admin/comments'>) {
  const sp = await searchParams;
  const filter = TABS.some(([v]) => v === sp.filter) ? (sp.filter as CommentFilter) : 'pending';
  const page = Math.max(1, Number(sp.page) || 1);
  const [user, data] = await Promise.all([
    getCurrentAdmin(),
    adminApi<CommentsPage>(`/blog-comments?filter=${filter}&page=${page}`),
  ]);
  const manage = canManage(user, 'content');
  const returnTo = `/admin/comments?filter=${filter}${page > 1 ? `&page=${page}` : ''}`;

  return (
    <>
      {manage ? null : <ReadOnlyNotice />}
      <PageHeader
        title="Comments"
        description="Readers' comments on blog articles. They appear under the article once approved."
      />
      <div className="mb-4 flex gap-2">
        {TABS.map(([value, label]) => (
          <Link
            key={value}
            href={`/admin/comments?filter=${value}`}
            className={`rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 ${filter === value ? 'bg-blue-600 text-white ring-blue-600' : 'text-slate-300 ring-ink-600 hover:bg-ink-800'}`}
          >
            {label}
            {value === 'pending' ? (
              <span className="opacity-70"> {data.counts.pending}</span>
            ) : null}
            {value === 'approved' ? (
              <span className="opacity-70"> {data.counts.approved}</span>
            ) : null}
          </Link>
        ))}
      </div>
      <div className="space-y-3">
        {data.items.length ? (
          data.items.map((c) => (
            <article
              key={c.id}
              className={`admin-card p-5 ${c.approved ? '' : 'ring-1 ring-amber-500/40'}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <p className="text-sm text-slate-400">
                  <strong className="text-fg">{c.name}</strong> on{' '}
                  <a
                    href={`/blog/${c.post.slug}`}
                    target="_blank"
                    rel="noopener"
                    className="admin-link"
                  >
                    {c.post.title}
                  </a>
                </p>
                <span className="text-xs text-slate-500">{timeAgo(c.createdAt)}</span>
              </div>
              <p className="mt-2 whitespace-pre-line text-sm text-slate-200">{c.body}</p>
              {manage ? (
                <div className="mt-3 flex items-center gap-2">
                  <form action={setCommentApproved.bind(null, c.id, !c.approved, returnTo)}>
                    <button
                      type="submit"
                      className={c.approved ? small : 'admin-btn-primary text-xs'}
                    >
                      {c.approved ? 'Hide' : 'Approve'}
                    </button>
                  </form>
                  <DeleteButton
                    action={deleteComment.bind(null, c.id, returnTo)}
                    iconOnly
                    confirm={`Delete the comment from ${c.name}?`}
                  />
                </div>
              ) : null}
            </article>
          ))
        ) : (
          <div className="admin-card p-12 text-center text-sm text-slate-500">
            {filter === 'pending' ? 'No comments waiting for approval.' : 'No comments.'}
          </div>
        )}
      </div>
      <Pagination
        page={data.page}
        pageSize={data.pageSize}
        total={data.total}
        totalPages={data.totalPages}
        basePath="/admin/comments"
        query={{ filter }}
      />
    </>
  );
}
