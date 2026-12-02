import Link from 'next/link';

/** Discounts & coupons: Coupon codes | Delivery offers (demo discTab). */
export function DiscountTabs({
  on,
  coupons,
  offers,
}: {
  on: 'coupons' | 'delivery';
  coupons: number | null;
  offers: number | null;
}) {
  const tabs: ['coupons' | 'delivery', string, string, number | null][] = [
    ['coupons', 'Coupon codes', '/admin/coupons', coupons],
    ['delivery', 'Delivery offers', '/admin/coupons/delivery', offers],
  ];
  return (
    <div className="tabs" style={{ width: 'max-content', maxWidth: '100%' }}>
      {tabs.map(([k, l, href, n]) => (
        <Link
          key={k}
          href={href}
          className={on === k ? 'on' : undefined}
          style={{ textDecoration: 'none' }}
        >
          {l}
          {n !== null ? <span className="c">{n}</span> : null}
        </Link>
      ))}
    </div>
  );
}
