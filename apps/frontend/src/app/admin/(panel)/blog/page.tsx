import { type AdminBlogPost, BLOG_CATEGORIES, canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { DeleteButton, ReadOnlyNotice } from '@/components/admin/feedback';
import { AdminIcon } from '@/components/admin/icon';
import { PageHeader } from '@/components/admin/ui';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { deleteBlogPost } from './actions';

export const metadata: Metadata = { title: 'Blog posts' };

const dhakaDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', {
    timeZone: 'Asia/Dhaka',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

/** Content → Blog posts: articles on /blog (drafts first). */
export default async function BlogPostsPage() {
  const [user, posts] = await Promise.all([
    getCurrentAdmin(),
    adminApi<AdminBlogPost[]>('/blog-posts'),
  ]);
  const manage = canManage(user, 'content');

  return (
    <>
      {manage ? null : <ReadOnlyNotice />}
      <PageHeader
        title="Blog posts"
        description={
          <>
            Articles on the{' '}
            <a href="/blog" target="_blank" rel="noopener" className="admin-link">
              blog
            </a>
            . Drafts are only visible here.
          </>
        }
      >
        {manage ? (
          <Link href="/admin/blog/new" className="admin-btn-primary">
            <AdminIcon name="plus" className="size-4" /> Write article
          </Link>
        ) : null}
      </PageHeader>

      <div className="admin-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Article</th>
                <th>Category</th>
                <th>Status</th>
                <th>Comments</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {posts.length ? (
                posts.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div className="flex items-center gap-3">
                        {p.coverImage ? (
                          <img
                            src={p.coverImage}
                            alt=""
                            className="size-10 rounded-lg object-cover"
                          />
                        ) : (
                          <span className="grid size-10 place-items-center rounded-lg bg-ink-800 text-slate-500">
                            <AdminIcon name="edit" className="size-4" />
                          </span>
                        )}
                        <div className="min-w-0">
                          <Link
                            href={`/admin/blog/${p.id}/edit`}
                            className="font-semibold text-fg hover:text-blue-300"
                          >
                            {p.title}
                          </Link>
                          <p className="font-mono text-xs text-slate-500">
                            /blog/{p.slug} · {p.readMinutes} min read
                            {p.isFeatured ? ' · featured' : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="text-slate-300">{BLOG_CATEGORIES[p.category]}</td>
                    <td>
                      {p.publishedAt ? (
                        <span className="text-sm text-emerald-400">
                          Published {dhakaDate(p.publishedAt)}
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-amber-500/10 px-2.5 py-0.5 text-xs font-semibold text-amber-400 ring-1 ring-amber-500/20">
                          Draft
                        </span>
                      )}
                    </td>
                    <td className="text-sm text-slate-300">
                      {p.comments.approved}
                      {p.comments.pending ? (
                        <Link href="/admin/comments" className="ml-2 text-xs text-amber-400">
                          {p.comments.pending} waiting
                        </Link>
                      ) : null}
                    </td>
                    <td>
                      <div className="flex items-center justify-end gap-1">
                        {p.publishedAt ? (
                          <a
                            href={`/blog/${p.slug}`}
                            target="_blank"
                            rel="noopener"
                            className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-ink-700 hover:text-fg"
                            title="View"
                          >
                            <AdminIcon name="external" className="size-4" />
                          </a>
                        ) : null}
                        <Link
                          href={`/admin/blog/${p.id}/edit`}
                          className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-ink-700 hover:text-fg"
                          title={manage ? 'Edit' : 'View'}
                        >
                          <AdminIcon name={manage ? 'edit' : 'eye'} className="size-4" />
                        </Link>
                        {manage ? (
                          <DeleteButton
                            action={deleteBlogPost.bind(null, p.id)}
                            iconOnly
                            confirm={`Delete “${p.title}” and its comments?`}
                          />
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-500">
                    No articles yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
