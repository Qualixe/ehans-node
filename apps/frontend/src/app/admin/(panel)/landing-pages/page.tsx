import { type AdminLandingPage, type LandingStats, canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { DeleteButton, ReadOnlyNotice } from '@/components/admin/feedback';
import { AdminIcon } from '@/components/admin/icon';
import { PageHeader } from '@/components/admin/ui';
import { money } from '@/lib/admin/format';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { deleteLandingPage } from './actions';

export const metadata: Metadata = { title: 'Landing pages' };

/** Landing Pages → All: single-product sales pages for ads, with the orders each brought. */
export default async function LandingPagesPage() {
  const [user, pages, stats] = await Promise.all([
    getCurrentAdmin(),
    adminApi<AdminLandingPage[]>('/landing-pages'),
    adminApi<Record<string, LandingStats>>('/landing-stats'),
  ]);
  const manage = canManage(user, 'marketing');

  return (
    <>
      {manage ? null : <ReadOnlyNotice />}
      <PageHeader
        title="Landing pages"
        description="One-product sales pages for your ads, with their own order form. Orders from them show the source “Landing page”."
      >
        {manage ? (
          <Link href="/admin/landing-pages/create" className="admin-btn-primary">
            <AdminIcon name="plus" className="size-4" /> Create landing page
          </Link>
        ) : null}
      </PageHeader>

      <div className="admin-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Page</th>
                <th>Product</th>
                <th>Orders</th>
                <th>Delivered</th>
                <th>Order value</th>
                <th>Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pages.length ? (
                pages.map((p) => {
                  const s = stats[p.id] ?? { orders: 0, delivered: 0, value: 0 };
                  const live = p.isActive && p.product?.isActive;
                  return (
                    <tr key={p.id}>
                      <td>
                        <Link
                          href={`/admin/landing-pages/${p.id}/edit`}
                          className="font-semibold text-fg hover:text-blue-300"
                        >
                          {p.title}
                        </Link>
                        <p className="font-mono text-xs text-slate-500">/lp/{p.slug}</p>
                      </td>
                      <td>
                        {p.product ? (
                          <div className="flex items-center gap-2">
                            {p.product.image ? (
                              <img
                                src={p.product.image}
                                alt=""
                                className="size-8 rounded object-cover"
                              />
                            ) : null}
                            <span className="text-slate-300">{p.product.name}</span>
                          </div>
                        ) : (
                          <span className="text-rose-400">Product deleted</span>
                        )}
                      </td>
                      <td className="tabular-nums text-slate-200">{s.orders}</td>
                      <td className="tabular-nums text-slate-300">{s.delivered}</td>
                      <td className="tabular-nums text-slate-300">{money(s.value)}</td>
                      <td>
                        {live ? (
                          <span className="inline-flex rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-400 ring-1 ring-emerald-500/20">
                            Live
                          </span>
                        ) : (
                          <span
                            className="inline-flex rounded-full bg-slate-500/10 px-2.5 py-0.5 text-xs font-semibold text-slate-400 ring-1 ring-slate-500/20"
                            title={
                              p.isActive ? 'Its product is switched off or deleted' : undefined
                            }
                          >
                            {p.isActive ? 'Product off' : 'Off'}
                          </span>
                        )}
                      </td>
                      <td>
                        <div className="flex items-center justify-end gap-1">
                          {live ? (
                            <a
                              href={`/lp/${p.slug}`}
                              target="_blank"
                              rel="noopener"
                              className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-ink-700 hover:text-fg"
                              title="Open page"
                            >
                              <AdminIcon name="external" className="size-4" />
                            </a>
                          ) : null}
                          <Link
                            href={`/admin/landing-pages/${p.id}/edit`}
                            className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-ink-700 hover:text-fg"
                            title={manage ? 'Edit' : 'View'}
                          >
                            <AdminIcon name={manage ? 'edit' : 'eye'} className="size-4" />
                          </Link>
                          {manage ? (
                            <DeleteButton
                              action={deleteLandingPage.bind(null, p.id)}
                              iconOnly
                              confirm={`Delete “${p.title}”? Its link stops working; orders keep their history.`}
                            />
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    No landing pages yet. Create one for the product you&rsquo;re advertising.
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
