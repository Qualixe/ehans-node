import {
  type AdminCategoryTree,
  type AdminPage,
  type AdminProductRow,
  canManage,
  PRODUCT_STATUS_FILTERS,
  type ProductStatusFilter,
} from '@ehans/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon } from '@/components/admin/demo-icon';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { ToastProvider } from '@/components/admin/panel/panel-ui';
import { tk } from '@/components/admin/panel/fmt';
import {
  FilterSelect,
  Pager,
  RemoveButton,
  SearchBox,
  Thumb,
} from '@/components/admin/products/list-ui';
import { QuickStock, StockPill } from '@/components/admin/products/stock-controls';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { deleteProduct, duplicateProduct } from './actions';

export const metadata: Metadata = { title: 'Products & stock' };

/** Demo pageProducts, plus search, filters and the edit screen. */
export default async function ProductsPage({ searchParams }: PageProps<'/admin/products'>) {
  const sp = await searchParams;
  const q = typeof sp.q === 'string' ? sp.q.trim().slice(0, 100) : '';
  const category =
    typeof sp.category === 'string' && /^[0-9a-f-]{36}$/i.test(sp.category) ? sp.category : '';
  const status: ProductStatusFilter | '' = (PRODUCT_STATUS_FILTERS as readonly string[]).includes(
    String(sp.status),
  )
    ? (sp.status as ProductStatusFilter)
    : '';
  const page = Math.max(1, Number(sp.page) || 1);
  const filters: Record<string, string> = {
    ...(q ? { q } : {}),
    ...(category ? { category } : {}),
    ...(status ? { status } : {}),
  };
  const query = new URLSearchParams({ ...filters, page: String(page) }).toString();
  const [user, products, tree] = await Promise.all([
    getCurrentAdmin(),
    adminApi<AdminPage<AdminProductRow>>(`/products?${query}`),
    adminApi<AdminCategoryTree>('/categories'),
  ]);
  const manage = canManage(user, 'products');
  const manageStock = canManage(user, 'inventory');
  const returnTo = `/admin/products?${query}`;
  const withoutQ = new URLSearchParams(filters);
  withoutQ.delete('q');

  return (
    <ToastProvider>
      {manage ? null : <ReadOnlyNotice />}
      <form method="get" action="/admin/products" className="toolbar">
        <SearchBox
          q={q}
          placeholder="Search name, SKU or brand"
          clearHref={`/admin/products?${withoutQ.toString()}`}
          instant
        />
        {category ? <input type="hidden" name="category" value={category} /> : null}
        {status ? <input type="hidden" name="status" value={status} /> : null}
        <FilterSelect
          name="category"
          value={category}
          basePath="/admin/products"
          query={filters}
          label="Category"
        >
          <option value="">All categories</option>
          {tree.flatMap((root) => [
            <option key={root.id} value={root.id}>
              {root.name}
            </option>,
            ...root.children.map((c) => (
              <option key={c.id} value={c.id}>
                — {c.name}
              </option>
            )),
          ])}
        </FilterSelect>
        {manage ? (
          <Link href="/admin/products/create" className="btn primary">
            <Icon name="plus" />
            Add product
          </Link>
        ) : null}
      </form>
      <div className="rchips" style={{ marginBottom: 12 }}>
        {(
          [
            ['', 'All'],
            ['active', 'Active'],
            ['draft', 'Draft'],
            ['hidden', 'Hidden'],
            ['low', 'Low stock'],
            ['out', 'Out of stock'],
          ] as const
        ).map(([k, l]) => {
          const qs = new URLSearchParams({ ...filters, ...(k ? { status: k } : {}) });
          if (!k) qs.delete('status');
          return (
            <Link
              key={k || 'all'}
              href={`/admin/products?${qs.toString()}`}
              className={`rchip ${status === k ? 'on' : ''}`}
            >
              {l}
            </Link>
          );
        })}
      </div>

      <div className="card">
        <div className="tbl-wrap">
          <table className="simple" style={{ minWidth: 980 }}>
            <thead>
              <tr>
                <th>Product</th>
                <th>Category</th>
                <th>Sell price</th>
                <th>Buy price</th>
                <th>Margin</th>
                <th>Sold</th>
                <th>Stock</th>
                {manageStock ? <th>Update stock</th> : null}
                <th></th>
              </tr>
            </thead>
            <tbody>
              {products.items.map((p) => {
                const margin = p.costPerItem === null ? null : p.price - p.costPerItem;
                return (
                  <tr key={p.id}>
                    <td>
                      <div className="row">
                        <Thumb src={p.image} />
                        <div>
                          <Link href={`/admin/products/${p.id}/edit`}>
                            <b>{p.name}</b>
                          </Link>
                          <div className="small muted">
                            {p.sku}
                            {p.variantCount > 1 ? ` · ${p.variantCount} variants` : ''}
                            {p.isFeatured ? ' · Featured' : ''}
                            {p.isActive ? null : (
                              <span className="tag src">{p.isDraft ? 'Draft' : 'Hidden'}</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="muted">{p.categoryName ?? '—'}</td>
                    <td className="num">
                      <b>{tk(p.price)}</b>
                      {p.compareAtPrice && p.compareAtPrice > p.price ? (
                        <>
                          {' '}
                          <s className="small muted">{tk(p.compareAtPrice)}</s>
                        </>
                      ) : null}
                    </td>
                    <td className="num muted">
                      {p.costPerItem === null ? 'Not set' : tk(p.costPerItem)}
                    </td>
                    <td className="num">
                      {margin === null ? (
                        <span className="muted">—</span>
                      ) : (
                        <>
                          <b style={{ color: margin >= 0 ? 'var(--ok)' : 'var(--bad)' }}>
                            {margin < 0 ? `−${tk(-margin)}` : tk(margin)}
                          </b>{' '}
                          {p.price > 0 ? (
                            <span className="small muted">
                              {Math.round((margin / p.price) * 100)}%
                            </span>
                          ) : null}
                        </>
                      )}
                    </td>
                    <td className="num">{p.soldCount}</td>
                    <td>
                      <StockPill stock={p.stock} low={p.lowStockAlert} />
                    </td>
                    {manageStock ? (
                      <td>
                        {p.stockLine ? (
                          <QuickStock line={p.stockLine} stock={p.stock} />
                        ) : (
                          <Link
                            className="btn sm"
                            href={`/admin/inventory?q=${encodeURIComponent(p.sku)}`}
                          >
                            By variant
                          </Link>
                        )}
                      </td>
                    ) : null}
                    <td>
                      <div className="acts">
                        <a
                          className="ibtn"
                          href={`/products/${p.slug}`}
                          target="_blank"
                          rel="noopener"
                          title="View in store"
                          aria-label="View in store"
                        >
                          <Icon name="eye" />
                        </a>
                        <Link
                          className="ibtn"
                          href={`/admin/products/${p.id}/edit`}
                          title="Edit"
                          aria-label="Edit"
                        >
                          <Icon name="edit" />
                        </Link>
                        {manage ? (
                          <form
                            action={duplicateProduct.bind(null, p.id)}
                            style={{ display: 'contents' }}
                          >
                            <button
                              type="submit"
                              className="ibtn"
                              title="Duplicate"
                              aria-label={`Duplicate “${p.name}”`}
                            >
                              <Icon name="copy" />
                            </button>
                          </form>
                        ) : null}
                        {manage ? (
                          <RemoveButton
                            action={deleteProduct.bind(null, p.id, returnTo)}
                            title="Delete product?"
                            text={`Delete “${p.name}”? This cannot be undone.`}
                          />
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {products.items.length ? null : (
                <tr>
                  <td colSpan={manageStock ? 9 : 8}>
                    <div className="empty">No products found.</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <Pager {...products} basePath="/admin/products" query={filters} />
    </ToastProvider>
  );
}
