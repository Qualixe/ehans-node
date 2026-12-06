import {
  type AdminPage,
  type AdminReview,
  type ReviewStatusFilter,
  canManage,
} from '@ehans/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { Pager, RemoveButton } from '@/components/admin/products/list-ui';
import { timeAgo } from '@/lib/admin/format';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { deleteReview, setReviewApproved } from './actions';

export const metadata: Metadata = { title: 'Reviews' };

const TABS: [ReviewStatusFilter, string][] = [
  ['pending', 'Pending'],
  ['approved', 'Approved'],
  ['all', 'All'],
];

/** Approve reviews before they appear on product pages (demo look). */
export default async function ReviewsPage({ searchParams }: PageProps<'/admin/reviews'>) {
  const sp = await searchParams;
  const status = TABS.some(([v]) => v === sp.status)
    ? (sp.status as ReviewStatusFilter)
    : 'pending';
  const page = Math.max(1, Number(sp.page) || 1);
  const [user, reviews] = await Promise.all([
    getCurrentAdmin(),
    adminApi<AdminPage<AdminReview>>(`/reviews?status=${status}&page=${page}`),
  ]);
  const manage = canManage(user, 'products');
  const returnTo = `/admin/reviews?status=${status}${page > 1 ? `&page=${page}` : ''}`;

  return (
    <>
      {manage ? null : <ReadOnlyNotice />}
      <div className="toolbar">
        <div className="seg">
          {TABS.map(([value, label]) => (
            <Link
              key={value}
              href={`/admin/reviews?status=${value}`}
              className={status === value ? 'on' : undefined}
              aria-current={status === value ? 'page' : undefined}
              style={{ textDecoration: 'none' }}
            >
              {label}
            </Link>
          ))}
        </div>
      </div>
      <div className="card">
        <div className="tbl-wrap">
          <table className="simple" style={{ minWidth: 860 }}>
            <thead>
              <tr>
                <th>Customer</th>
                <th>Rating</th>
                <th>Review</th>
                <th>Product</th>
                <th>Status</th>
                {manage ? <th></th> : null}
              </tr>
            </thead>
            <tbody>
              {reviews.items.map((r) => (
                <tr key={r.id}>
                  <td>
                    <b>{r.name}</b>
                    {r.email ? <div className="small muted">{r.email}</div> : null}
                    <div className="small muted">{timeAgo(r.createdAt)}</div>
                  </td>
                  <td
                    style={{ color: 'var(--warn)', whiteSpace: 'nowrap' }}
                    aria-label={`${r.rating} out of 5`}
                  >
                    {'★'.repeat(r.rating)}
                    <span style={{ color: 'var(--line-2)' }}>{'★'.repeat(5 - r.rating)}</span>
                  </td>
                  <td className="small" style={{ maxWidth: 380, whiteSpace: 'normal' }}>
                    {r.title ? <b style={{ display: 'block' }}>{r.title}</b> : null}
                    {r.body}
                  </td>
                  <td className="small">
                    <a href={`/products/${r.product.slug}`} target="_blank" rel="noopener">
                      {r.product.name}
                    </a>
                  </td>
                  <td>
                    <span className={`pill ${r.isApproved ? 't-confirmed' : 't-hold'}`}>
                      <span className="dot"></span>
                      {r.isApproved ? 'Approved' : 'Pending'}
                    </span>
                  </td>
                  {manage ? (
                    <td>
                      <div className="acts">
                        <form action={setReviewApproved.bind(null, r.id, !r.isApproved, returnTo)}>
                          <button
                            type="submit"
                            className={`btn sm${r.isApproved ? '' : ' primary'}`}
                          >
                            {r.isApproved ? 'Hide' : 'Approve'}
                          </button>
                        </form>
                        <RemoveButton
                          action={deleteReview.bind(null, r.id, returnTo)}
                          title="Delete review?"
                          text={`Delete the review by ${r.name}? This cannot be undone.`}
                        />
                      </div>
                    </td>
                  ) : null}
                </tr>
              ))}
              {reviews.items.length ? null : (
                <tr>
                  <td colSpan={manage ? 6 : 5}>
                    <div className="empty">No reviews here.</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <Pager {...reviews} basePath="/admin/reviews" query={{ status }} />
    </>
  );
}
