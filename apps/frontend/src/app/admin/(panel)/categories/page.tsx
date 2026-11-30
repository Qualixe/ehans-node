import { type AdminCategoryTree, canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon } from '@/components/admin/demo-icon';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { Head } from '@/components/admin/panel/ops-pages';
import { RemoveButton, Thumb } from '@/components/admin/products/list-ui';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { deleteCategory } from './actions';

export const metadata: Metadata = { title: 'Categories' };

/** Departments with their sub-categories (demo look). */
export default async function CategoriesPage() {
  const [user, tree] = await Promise.all([
    getCurrentAdmin(),
    adminApi<AdminCategoryTree>('/categories'),
  ]);
  const manage = canManage(user, 'products');
  const rows = tree.flatMap((root) => [root, ...root.children]);

  return (
    <>
      {manage ? null : <ReadOnlyNotice />}
      {manage ? (
        <Head>
          <Link href="/admin/categories/create" className="btn primary">
            <Icon name="plus" />
            Add category
          </Link>
        </Head>
      ) : null}
      <div className="card">
        <div className="tbl-wrap">
          <table className="simple" style={{ minWidth: 760 }}>
            <thead>
              <tr>
                <th>Name</th>
                <th>Slug</th>
                <th>Products</th>
                <th>Menu</th>
                <th>Home tile</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id}>
                  <td>
                    <div className="row" style={c.parentId ? { paddingLeft: 32 } : undefined}>
                      <Thumb src={c.image} icon="tag" />
                      <Link href={`/admin/categories/${c.id}/edit`}>
                        {c.parentId ? c.name : <b>{c.name}</b>}
                      </Link>
                    </div>
                  </td>
                  <td className="small muted">{c.slug}</td>
                  <td className="num">{c.productCount}</td>
                  <td>
                    <span className={`pill ${c.showInMenu ? 't-confirmed' : 't-returned'}`}>
                      <span className="dot"></span>
                      {c.showInMenu ? 'Shown' : 'Not in menu'}
                    </span>
                  </td>
                  <td className="num muted">{c.homePosition ? `#${c.homePosition}` : '—'}</td>
                  <td>
                    <div className="acts">
                      <a
                        className="ibtn"
                        href={`/collections/${c.slug}`}
                        target="_blank"
                        rel="noopener"
                        title="View in store"
                        aria-label="View in store"
                      >
                        <Icon name="globe" />
                      </a>
                      <Link
                        className="ibtn"
                        href={`/admin/categories/${c.id}/edit`}
                        title="Edit"
                        aria-label="Edit"
                      >
                        <Icon name="edit" />
                      </Link>
                      {manage ? (
                        <RemoveButton
                          action={deleteCategory.bind(null, c.id)}
                          title="Delete category?"
                          text={`Delete category “${c.name}”? This cannot be undone.`}
                        />
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
              {rows.length ? null : (
                <tr>
                  <td colSpan={6}>
                    <div className="empty">No categories yet.</div>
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
