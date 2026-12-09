'use client';

import type {
  HomeProductGrid,
  ProductCard as ProductCardData,
  ProductListResponse,
} from '@ehans/shared';
import { useEffect, useId, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api-client';
import { ProductCard } from '../product-card';

function SkeletonItem() {
  return (
    <li className="product-card-grid__item product-card-grid__item--skeleton" aria-hidden="true">
      <div className="card-skeleton">
        <div className="card-skeleton__block card-skeleton__image"></div>
        <div className="card-skeleton__content">
          <div className="card-skeleton__block card-skeleton__line"></div>
          <div className="card-skeleton__block card-skeleton__line card-skeleton__line--short"></div>
          <div className="card-skeleton__block card-skeleton__button"></div>
        </div>
      </div>
    </li>
  );
}

/**
 * Live home "Trending Items" section (`.product-card-grid`): the first page is server
 * rendered; the next page is appended as the shopper scrolls near the end (infinite scroll), with
 * skeleton cards while it loads. If a page can't be loaded, a link to the collection is shown.
 */
export function TrendingGrid({ grid }: { grid: HomeProductGrid }) {
  const gridId = `ProductCardGrid-${useId().replace(/:/g, '')}`;
  const [items, setItems] = useState<ProductCardData[]>(grid.items);
  const [firstNew, setFirstNew] = useState(grid.items.length);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [total, setTotal] = useState(grid.total);
  const [failed, setFailed] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);

  const remaining = Math.max(0, total - items.length);

  async function showMore() {
    if (loading || failed) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({
        category: grid.category.slug,
        sort: 'manual',
        pageSize: String(grid.pageSize),
        page: String(page + 1),
      });
      const next = await apiFetch<ProductListResponse>(`/catalog/products?${params.toString()}`);
      const seen = new Set(items.map((p) => p.id));
      setFirstNew(items.length);
      setItems([...items, ...next.items.filter((p) => !seen.has(p.id))]);
      setTotal(next.total);
      setPage(next.page);
    } catch {
      // stop loading by itself; the collection link below takes over
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  // load the next page once the end of the grid comes within ~600 px of the screen
  const more = remaining > 0 && !loading && !failed;
  const showMoreRef = useRef(showMore);
  useEffect(() => {
    showMoreRef.current = showMore;
  });
  useEffect(() => {
    const el = sentinel.current;
    if (!more || !el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) void showMoreRef.current();
      },
      { rootMargin: '0px 0px 600px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [more, items.length]);

  if (!items.length) return null;

  return (
    <section className="product-card-grid">
      <div className="container">
        <div className="card-slider-section-heading">
          <h2 className="title">{grid.title}</h2>
        </div>
        <ul
          className="product-card-grid__items list-unstyled"
          id={gridId}
          role="list"
          aria-busy={loading ? 'true' : undefined}
        >
          {items.map((p, i) => (
            <li
              key={p.id}
              className={`product-card-grid__item${i >= firstNew ? ' product-card-grid__item--new' : ''}`}
            >
              <ProductCard product={p} />
            </li>
          ))}
          {loading
            ? Array.from({ length: Math.min(grid.pageSize, remaining) }, (_, i) => (
                <SkeletonItem key={`skeleton-${i}`} />
              ))
            : null}
        </ul>
        <div
          className="product-card-grid__more"
          data-product-grid-more=""
          style={
            {
              '--product-grid-progress': (items.length / Math.max(1, total)).toFixed(3),
            } as React.CSSProperties
          }
        >
          <p className="product-card-grid__status visually-hidden" role="status">
            Showing {items.length} of {total} products
          </p>
          <div className="product-card-grid__progress" aria-hidden="true">
            <span className="product-card-grid__progress-bar"></span>
          </div>
          {/* infinite scroll: reaching this loads the next page */}
          {remaining > 0 ? (
            <div ref={sentinel} aria-hidden="true" style={{ height: 1 }}></div>
          ) : null}
          {failed && remaining > 0 ? (
            <a
              href={`/collections/${grid.category.slug}`}
              className="product-card-grid__more-btn"
              aria-controls={gridId}
            >
              <span className="product-card-grid__more-label">See all products</span>
            </a>
          ) : null}
        </div>
      </div>
    </section>
  );
}
