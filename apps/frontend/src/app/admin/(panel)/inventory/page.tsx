import { type InventoryPage, type StockFilter, canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { Kpi } from '@/components/admin/panel/ops-pages';
import { ToastProvider } from '@/components/admin/panel/panel-ui';
import { tk } from '@/components/admin/panel/fmt';
import { FilterSelect, Pager, SearchBox, Thumb } from '@/components/admin/products/list-ui';
import { QuickStock, SetStock, StockPill } from '@/components/admin/products/stock-controls';
import { number } from '@/lib/admin/format';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Stock levels' };

/** Stock per variant (demo look): quick buttons, or type the counted quantity. */
export default async function InventoryPage({ searchParams }: PageProps<'/admin/inventory'>) {
  const sp = await searchParams;
  const stock: StockFilter | undefined =
    sp.stock === 'low' || sp.stock === 'out' ? sp.stock : undefined;
  const q = typeof sp.q === 'string' ? sp.q.trim().slice(0, 100) : '';
  const page = Math.max(1, Number(sp.page) || 1);
  const filters: Record<string, string> = { ...(stock ? { stock } : {}), ...(q ? { q } : {}) };
  const query = new URLSearchParams({ ...filters, page: String(page) }).toString();
  const [user, inv] = await Promise.all([
    getCurrentAdmin(),
    adminApi<InventoryPage>(`/inventory?${query}`),
  ]);
  const manage = canManage(user, 'inventory');

  return (
    <ToastProvider>
      {manage ? null : <ReadOnlyNotice />}
      <div className="kpis" style={{ gridTemplateColumns: 'repeat(4,minmax(0,1fr))' }}>
        <Kpi
          label="Units in stock"
          icon="box"
          value={number(inv.summary.units)}
          hint="All products and variants"
          color="var(--info)"
        />
        <Kpi
          label="Stock value"
          icon="cash"
          value={tk(inv.summary.value)}
          hint="At sell price"
          color="var(--ok)"
        />
        <Kpi
          label="Low stock"
          icon="alert"
          value={number(inv.summary.low)}
          hint={<Link href="/admin/inventory?stock=low">{inv.threshold} or fewer left</Link>}
          color="var(--warn)"
        />
        <Kpi
          label="Out of stock"
          icon="ban"
          value={number(inv.summary.out)}
          hint={<Link href="/admin/inventory?stock=out">Show these</Link>}
          color="var(--bad)"
        />
      </div>

      <form method="get" action="/admin/inventory" className="toolbar">
        <SearchBox
          q={q}
          placeholder="Search product, variant or SKU"
          clearHref={stock ? `/admin/inventory?stock=${stock}` : '/admin/inventory'}
        />
        {stock ? <input type="hidden" name="stock" value={stock} /> : null}
        <FilterSelect
          name="stock"
          value={stock ?? ''}
          basePath="/admin/inventory"
          query={filters}
          label="Stock level"
        >
          <option value="">All stock levels</option>
          <option value="low">Low stock</option>
          <option value="out">Out of stock</option>
        </FilterSelect>
      </form>

      <div className="card">
        <div className="tbl-wrap">
          <table className="simple" style={{ minWidth: 860 }}>
            <thead>
              <tr>
                <th>Product</th>
                <th>SKU</th>
                <th>Stock</th>
                <th>Value</th>
                {manage ? (
                  <>
                    <th>Update stock</th>
                    <th>Counted quantity</th>
                  </>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {inv.items.map((row) => (
                <tr key={`${row.kind}-${row.id}`}>
                  <td>
                    <div className="row">
                      <Thumb src={row.image} />
                      <div>
                        <Link href={`/admin/products/${row.productId}/edit`}>
                          <b>{row.productName}</b>
                        </Link>
                        <div className="small muted">
                          {row.variantTitle && row.variantTitle !== 'Default Title'
                            ? row.variantTitle
                            : row.categoryName}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="small muted">{row.sku || '—'}</td>
                  <td>
                    <StockPill stock={row.stock} />
                  </td>
                  <td className="num muted">{tk(row.stock * row.price)}</td>
                  {manage ? (
                    <>
                      <td>
                        <QuickStock line={row} stock={row.stock} />
                      </td>
                      <td>
                        <SetStock line={row} stock={row.stock} />
                      </td>
                    </>
                  ) : null}
                </tr>
              ))}
              {inv.items.length ? null : (
                <tr>
                  <td colSpan={manage ? 6 : 4}>
                    <div className="empty">Nothing to show.</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <Pager {...inv} basePath="/admin/inventory" query={filters} />
    </ToastProvider>
  );
}
