'use client';

import {
  type AdminLandingPage,
  type LandingProductChoice,
  type LandingStats,
  type LandingStatus,
} from '@ehans/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { duplicateLanding, setLandingStatus } from '@/app/admin/(panel)/landing-pages/actions';
import { Icon } from '../demo-icon';
import { tk, ToastProvider, useCopy, useToast } from '../panel/panel-ui';

const STATUS: Record<LandingStatus, [string, string]> = {
  live: ['Live', 't-confirmed'],
  draft: ['Draft', 't-returned'],
  paused: ['Paused', 't-hold'],
};

export function LandingPagesScreen(props: {
  pages: AdminLandingPage[];
  stats: Record<string, LandingStats>;
  products: LandingProductChoice[];
  manage: boolean;
}) {
  return (
    <ToastProvider>
      <Screen {...props} />
    </ToastProvider>
  );
}

/** Growth → Landing pages (demo pageLanding). */
function Screen({
  pages,
  stats,
  products,
  manage,
}: {
  pages: AdminLandingPage[];
  stats: Record<string, LandingStats>;
  products: LandingProductChoice[];
  manage: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const copy = useCopy();
  const [pending, start] = useTransition();
  const byId = new Map(products.map((p) => [p.id, p]));
  const statOf = (id: string) => stats[id] ?? { orders: 0, delivered: 0, value: 0 };
  const visits = pages.reduce((n, p) => n + p.visits, 0);
  const orders = pages.reduce((n, p) => n + statOf(p.id).orders, 0);
  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, msg: string) =>
    start(async () => {
      const r = await fn();
      toast(r.ok ? msg : (r.error ?? 'Failed'));
      if (r.ok) router.refresh();
    });

  return (
    <>
      <div className="kpis" style={{ gridTemplateColumns: 'repeat(4,minmax(0,1fr))' }}>
        <div className="card kpi" style={{ ['--k' as string]: 'var(--ok)' }}>
          <div className="lbl">
            <Icon name="globe" />
            Live pages
          </div>
          <div className="val num">{pages.filter((p) => p.status === 'live').length}</div>
          <div className="hint">{pages.length} pages in total</div>
        </div>
        <div className="card kpi" style={{ ['--k' as string]: 'var(--info)' }}>
          <div className="lbl">
            <Icon name="users" />
            Visitors
          </div>
          <div className="val num">{visits.toLocaleString('en-IN')}</div>
          <div className="hint">From ads and links</div>
        </div>
        <div className="card kpi" style={{ ['--k' as string]: 'var(--brand)' }}>
          <div className="lbl">
            <Icon name="bag" />
            Orders
          </div>
          <div className="val num">{orders}</div>
          <div className="hint">Placed on landing pages</div>
        </div>
        <div className="card kpi" style={{ ['--k' as string]: 'var(--warn)' }}>
          <div className="lbl">
            <Icon name="hist" />
            Conversion
          </div>
          <div className="val num">{((orders / Math.max(1, visits)) * 100).toFixed(1)}%</div>
          <div className="hint">Orders ÷ visitors</div>
        </div>
      </div>

      {manage ? (
        <div className="card lp-cta">
          <div style={{ flex: 1 }}>
            <h2 className="section-title">Build a landing page</h2>
            <p className="small muted" style={{ margin: '4px 0 0' }}>
              Pick a product and paste your own HTML page. Put [checkout] where the order form goes:
              it becomes the real checkout with cash on delivery.
            </p>
          </div>
          <Link className="btn primary" href="/admin/landing-pages/new">
            <Icon name="plus" />
            New landing page
          </Link>
        </div>
      ) : null}

      <div className="lp-grid">
        {pages.map((x) => {
          const p = byId.get(x.productId);
          const s = statOf(x.id);
          const cr = (s.orders / Math.max(1, x.visits)) * 100;
          const price = x.offerPrice ?? p?.price ?? 0;
          const was = x.regularPrice ?? (x.offerPrice === null ? p?.compareAtPrice : null);
          return (
            <div key={x.id} className="card lp">
              <div className="lp-shot" style={{ ['--c' as string]: 'var(--brand)' }}>
                {x.product?.image ? (
                  <img className="lp-thumb" src={x.product.image} alt="" />
                ) : null}
                <span
                  style={{
                    position: 'absolute',
                    top: 10,
                    right: 10,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <span className={`pill ${STATUS[x.status][1]}`}>
                    <span className="dot"></span>
                    {STATUS[x.status][0]}
                  </span>
                  {/* only live pages are public (a draft or paused page is "not found") */}
                  {x.status === 'live' ? (
                    <a
                      className="ibtn sm"
                      href={`/lp/${x.slug}`}
                      target="_blank"
                      rel="noopener"
                      title="Open page in a new tab"
                      aria-label={`Open /lp/${x.slug} in a new tab`}
                      style={{ background: '#fff' }}
                    >
                      <Icon name="globe" />
                    </a>
                  ) : null}
                </span>
                <b>{x.headline}</b>
                <span className="lp-price">
                  {tk(price)} {was ? <s>{tk(was)}</s> : null}
                </span>
              </div>
              <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="small muted num">
                  /lp/{x.slug}
                  {x.product && !x.product.isActive ? ' · product is switched off' : ''}
                </div>
                <div className="mstats">
                  <div>
                    <b className="num">{x.visits.toLocaleString('en-IN')}</b>
                    <span>visitors</span>
                  </div>
                  <div>
                    <b className="num">{s.orders}</b>
                    <span>orders</span>
                  </div>
                  <div>
                    <b
                      className="num"
                      style={{
                        color: cr >= 3 ? 'var(--ok)' : cr >= 1.5 ? 'var(--warn)' : 'var(--bad)',
                      }}
                    >
                      {cr.toFixed(1)}%
                    </b>
                    <span>conversion</span>
                  </div>
                </div>
                <div className="row">
                  {manage ? (
                    <Link className="btn sm" href={`/admin/landing-pages/${x.id}`}>
                      <Icon name="edit" />
                      Edit
                    </Link>
                  ) : null}
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() => copy(`${window.location.origin}/lp/${x.slug}`, 'Link copied')}
                  >
                    <Icon name="copy" />
                    Copy link
                  </button>
                  {manage ? (
                    <>
                      <button
                        type="button"
                        className="btn sm"
                        disabled={pending}
                        onClick={() =>
                          act(
                            () => setLandingStatus(x.id, x.status === 'live' ? 'paused' : 'live'),
                            x.status === 'live' ? 'Page paused' : 'Page is live',
                          )
                        }
                      >
                        <Icon name={x.status === 'live' ? 'pause' : 'check'} />
                        {x.status === 'live' ? 'Pause' : 'Publish'}
                      </button>
                      <button
                        type="button"
                        className="ibtn sm"
                        title="Duplicate page"
                        disabled={pending}
                        onClick={() => act(() => duplicateLanding(x.id), 'Copy created as draft')}
                      >
                        <Icon name="dup" />
                      </button>
                    </>
                  ) : null}
                </div>
              </div>
            </div>
          );
        })}
        {!pages.length ? (
          <div className="card empty" style={{ gridColumn: '1 / -1' }}>
            No landing pages yet.
          </div>
        ) : null}
      </div>
    </>
  );
}
