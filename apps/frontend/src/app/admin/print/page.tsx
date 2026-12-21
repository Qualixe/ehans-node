import { type PanelOrderDetail, PAYMENT_METHOD_LABELS, qrMatrix } from '@ehans/shared';
import { connection } from 'next/server';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PrintButton } from '../invoice/[number]/print-button';
import { MarkPrinted } from './mark-printed';
import { adminApi } from '@/lib/admin/session';
import type { PanelSettings, PublicStoreSettings } from '@ehans/shared';
import { getStoreSettings } from '@/lib/store-settings';

export const metadata: Metadata = { title: 'Print', robots: { index: false } };

const tk = (n: number) => `৳${Math.round(n).toLocaleString('en-US')}`;
const PAYMENT: Record<string, string> = PAYMENT_METHOD_LABELS;
const SIZES = {
  '3x4': '3 × 4 in packing slip',
  '4x3': '4 × 3 in sticker',
  '4x6': '4 × 6 in sticker',
  a4: 'A4 (8 per page)',
} as const;
type Size = keyof typeof SIZES;

// plain printable sheets, outside the admin shell
const CSS = `
.pr{min-height:100vh;padding:24px;font:13px/1.45 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#111827;background:#f3f4f6}
.pr .bar{max-width:820px;margin:0 auto 16px;display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.pr .bar a{padding:6px 10px;border-radius:8px;background:#fff;border:1px solid #e5e7eb;color:#111827;text-decoration:none;font-weight:600}
.pr .bar a.on{background:#111827;color:#fff;border-color:#111827}
.pr .bar button{margin-left:auto;background:#ff5554;color:#fff;border:0;border-radius:8px;padding:8px 14px;font-weight:600;cursor:pointer}
.pr .inv{max-width:820px;margin:0 auto 24px;background:#fff;padding:36px;border-radius:12px;page-break-after:always}
.pr .inv header{display:flex;justify-content:space-between;gap:24px;border-bottom:2px solid #111827;padding-bottom:16px}
.pr h1{margin:0;font-size:24px;font-weight:700}
.pr .muted{color:#6b7280}
.pr .grid{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin:20px 0}
.pr table{width:100%;border-collapse:collapse}
.pr th{text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:#6b7280;border-bottom:1px solid #e5e7eb;padding:6px 0}
.pr td{padding:8px 0;border-bottom:1px solid #f3f4f6}
.pr .num{text-align:right}
.pr .tot{margin-left:auto;width:280px;margin-top:12px}
.pr .tot div{display:flex;justify-content:space-between;padding:3px 0}
.pr .tot .g{border-top:2px solid #111827;margin-top:6px;padding-top:6px;font-weight:700;font-size:16px}
.pr .slips{max-width:820px;margin:0 auto;display:grid;gap:12px}
.pr .sz-4x3 .slip{width:4in;min-height:3in}
.pr .sz-4x6 .slip{width:4in;min-height:6in}
.pr .sz-a4{grid-template-columns:1fr 1fr}
.pr .sz-a4 .slip{min-height:2.6in}
.pr .slip{background:#fff;border:1.5px dashed #9ca3af;border-radius:8px;padding:12px;display:flex;flex-direction:column;gap:8px;page-break-inside:avoid}
.pr .sl-top{display:flex;justify-content:space-between;gap:8px;font-size:12px;border-bottom:1px solid #e5e7eb;padding-bottom:6px}
.pr .sl-cour{display:flex;justify-content:space-between;align-items:center;background:#f3f4f6;border-radius:6px;padding:8px}
.pr .sl-cour .cn{font:700 18px/1 ui-monospace,Menlo,monospace;letter-spacing:.04em}
.pr .sl-to{display:flex;flex-direction:column;gap:2px}
.pr .sl-to b{font-size:15px}
.pr .sl-items{font-size:12px;color:#374151}
.pr .sl-cod{display:flex;justify-content:space-between;align-items:center;margin-top:auto;border-top:1px solid #e5e7eb;padding-top:6px}
.pr .sl-cod b{font-size:20px}
.pr .sl-foot{font-size:11px;color:#6b7280;text-align:center}
/* 3 × 4 in packing slip (client's design): one slip per page */
.pr .slips.sz-3x4{justify-items:center}
@media screen{.pk{box-shadow:0 1px 4px rgb(0 0 0/.15)}}
.pk{width:3in;height:4in;box-sizing:border-box;padding:9px;background:#fff;color:#111;font-family:Figtree,'Hind Siliguri',sans-serif;page-break-after:always;break-after:page}
.pk *{box-sizing:border-box}
.pk .b{height:100%;border:1.5px solid #111;display:flex;flex-direction:column}
.pk .hd{display:flex;border-bottom:1.5px solid #111}
.pk .hl{flex:1;min-width:0;display:flex;flex-direction:column;border-right:1px solid #111}
.pk .logo{flex:1;padding:9px;display:flex;align-items:center;border-bottom:1px solid #111}
.pk .logo img{height:22px;width:auto;max-width:100%;display:block;object-fit:contain}
.pk .logo b{font-size:15px;font-weight:800}
.pk .ids{display:flex}
.pk .ids>div{flex:1;min-width:0;padding:5px 9px;display:flex;flex-direction:column;line-height:1.25}
.pk .ids>div+div{border-left:1px solid #111}
.pk .k{font-size:7px;font-weight:700;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pk .v{font-size:10.5px;font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pk .qr{width:74px;flex:none;padding:6px;display:flex;align-items:center;justify-content:center}
.pk .qr svg{width:60px;height:60px;display:block}
.pk .to{border-bottom:1.5px solid #111;padding:7px 9px;display:flex;flex-direction:column;gap:4px}
.pk .r{display:flex;justify-content:space-between;align-items:center;gap:8px}
.pk .f{display:flex;align-items:center;gap:5px;min-width:0}
.pk .f.top{align-items:flex-start}
.pk .ic{width:12px;height:14px;flex:none;display:flex;align-items:center;justify-content:center}
.pk .ic svg{width:11px;height:11px;fill:none;stroke:#111;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.pk .nm{min-width:0;font-size:11px;font-weight:600;line-height:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pk .ph{flex:none;font-size:11px;font-weight:600;line-height:14px;letter-spacing:.3px;font-variant-numeric:tabular-nums}
.pk .ad{font-size:9.5px;line-height:14px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.pk .its{display:flex;flex-direction:column;flex:1;min-height:0;overflow:hidden}
.pk .row{display:grid;grid-template-columns:minmax(0,1fr) 32px 46px}
.pk .row+.row{border-top:1px solid #111}
.pk .row:last-child{flex:1}
.pk .row>*+*{border-left:1px solid #111}
.pk .th{font-size:7.5px;font-weight:800}
.pk .th span{padding:4px 8px}
.pk .th span:nth-child(2){padding:4px 0;text-align:center}
.pk .th span:nth-child(3){text-align:right}
.pk .in{padding:4px 8px;display:flex;flex-direction:column;font-family:'Hind Siliguri',Figtree,sans-serif;min-width:0}
.pk .in b{font-size:10.5px;font-weight:500;line-height:1.3}
.pk .in small{font-size:9px;line-height:1.3}
.pk .q{padding:5px 0;text-align:center;font-size:10.5px;font-weight:600}
.pk .p{padding:5px 8px;text-align:right;font-size:10.5px;font-weight:700;white-space:nowrap}
.pk .ft{display:flex;border-top:1.5px solid #111}
.pk .ft>div{padding:5px 9px;display:flex;justify-content:space-between;align-items:center;gap:6px}
.pk .ft>div:first-child{flex:1;border-right:1px solid #111}
.pk .ft>div:last-child{width:112px}
.pk .ft span{font-size:8px;font-weight:700;line-height:14px;white-space:nowrap}
.pk .ft b{font-size:11px;font-weight:800;line-height:14px}
@media print{.pr .slips.sz-3x4{display:block}.pr .sz-3x4 .pk:last-child{page-break-after:auto;break-after:auto}}
@media print{.pr{background:#fff;padding:0}.pr .bar{display:none}.pr .inv{padding:0;border-radius:0}.pr .slips{gap:6px}}
`;

function Invoice({
  o,
  store,
  note,
}: {
  o: PanelOrderDetail;
  store: PublicStoreSettings;
  note: string;
}) {
  const date = new Date(o.createdAt).toLocaleDateString('en-US', {
    timeZone: 'Asia/Dhaka',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  return (
    <div className="inv">
      <header>
        <div>
          <h1>{store.name}</h1>
          <p className="muted">
            {store.phone} · {store.email}
          </p>
        </div>
        <div style={{ textAlign: 'right' }}>
          <h1>INVOICE</h1>
          <p className="muted">
            #{o.number}
            <br />
            {date}
          </p>
        </div>
      </header>
      <div className="grid">
        <div>
          <p className="muted" style={{ margin: '0 0 4px' }}>
            Bill to
          </p>
          <strong>{o.customerName}</strong>
          <br />
          {o.phone}
          {o.altPhone ? ` / ${o.altPhone}` : ''}
          <br />
          {o.address}, {o.district}
        </div>
        <div style={{ textAlign: 'right' }}>
          <p className="muted" style={{ margin: '0 0 4px' }}>
            Payment
          </p>
          <strong>{PAYMENT[o.payment] ?? o.payment}</strong>
          {o.courier?.consignmentId ? (
            <>
              <br />
              {o.courier.name} · CN {o.courier.consignmentId}
            </>
          ) : null}
        </div>
      </div>
      <table>
        <thead>
          <tr>
            <th>Item</th>
            <th className="num">Price</th>
            <th className="num">Qty</th>
            <th className="num">Total</th>
          </tr>
        </thead>
        <tbody>
          {o.items.map((i, k) => (
            <tr key={k}>
              <td>
                {i.name}
                {i.variantTitle || i.bundleTitle ? (
                  <span className="muted">
                    {' '}
                    ({[i.variantTitle, i.bundleTitle].filter(Boolean).join(' · ')})
                  </span>
                ) : null}
              </td>
              <td className="num">{tk(i.unitPrice)}</td>
              <td className="num">{i.quantity}</td>
              <td className="num">{tk(i.unitPrice * i.quantity)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="tot">
        <div>
          <span className="muted">Subtotal</span>
          <span>{tk(o.subtotal)}</span>
        </div>
        <div>
          <span className="muted">Delivery</span>
          <span>{tk(o.delivery)}</span>
        </div>
        {o.discount ? (
          <div>
            <span className="muted">Discount</span>
            <span>−{tk(o.discount)}</span>
          </div>
        ) : null}
        <div className="g">
          <span>Total</span>
          <span>{tk(o.total)}</span>
        </div>
        {o.advance ? (
          <>
            <div>
              <span className="muted">Advance paid</span>
              <span>−{tk(o.advance)}</span>
            </div>
            <div className="g">
              <span>Cash to collect</span>
              <span>{tk(o.due)}</span>
            </div>
          </>
        ) : null}
      </div>
      <p className="muted" style={{ marginTop: 32, textAlign: 'center' }}>
        {note || `Thank you for shopping with ${store.name}!`}
      </p>
    </div>
  );
}

function Slip({ o, store }: { o: PanelOrderDetail; store: PublicStoreSettings }) {
  return (
    <div className="slip">
      <div className="sl-top">
        <b>{store.name}</b>
        <span>#{o.number}</span>
        <span>
          {new Date(o.createdAt).toLocaleDateString('en-GB', {
            timeZone: 'Asia/Dhaka',
            day: 'numeric',
            month: 'short',
          })}
        </span>
      </div>
      <div className="sl-cour">
        {o.courier?.consignmentId ? (
          <>
            <b>{o.courier.name}</b>
            <span className="cn">CN {o.courier.consignmentId}</span>
          </>
        ) : (
          <>
            <b>Courier not assigned</b>
            <span className="muted">Assign a courier to get the CN</span>
          </>
        )}
      </div>
      <div className="sl-to">
        <span className="muted">To</span>
        <b>{o.customerName}</b>
        <b>{o.phone}</b>
        <span>
          {o.address}, {o.district}
        </span>
      </div>
      <div className="sl-items">{o.items.map((i) => `${i.name} × ${i.quantity}`).join(', ')}</div>
      <div className="sl-cod">
        <span>
          {o.insideDhaka ? 'Inside Dhaka' : 'Outside Dhaka'}
          {o.advance ? ` · advance ${tk(o.advance)} paid` : ''}
        </span>
        <b>COD {tk(o.due)}</b>
      </div>
      <div className="sl-foot">{store.phone} · পণ্য দেখে টাকা দিন</div>
    </div>
  );
}

/** QR code as crisp SVG squares (value = the courier consignment ID, else the order number). */
function Qr({ value }: { value: string }) {
  const m = qrMatrix(value);
  if (!m) return null;
  const n = m.length;
  let d = '';
  m.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) d += `M${x} ${y}h1v1h-1z`;
    }),
  );
  return (
    <svg viewBox={`-1 -1 ${n + 2} ${n + 2}`} shapeRendering="crispEdges" aria-label="QR code">
      <path d={d} fill="#111" />
    </svg>
  );
}

const SLIP_ITEMS = 5;
const ICONS = {
  user: (
    <>
      <circle cx="12" cy="8" r="4.5" />
      <path d="M3.5 21.5a8.5 8.5 0 0 1 17 0" />
    </>
  ),
  phone: (
    <path d="M21 16.5v3a2 2 0 0 1-2.2 2 18.5 18.5 0 0 1-8-2.9 18.2 18.2 0 0 1-5.6-5.6 18.5 18.5 0 0 1-2.9-8.1A2 2 0 0 1 4.3 2.5h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.6a2 2 0 0 1-.5 2.1L8.3 10.1a15 15 0 0 0 5.6 5.6l1.2-1.2a2 2 0 0 1 2.1-.5c.8.3 1.7.6 2.6.7a2 2 0 0 1 1.7 2z" />
  ),
  pin: (
    <>
      <path d="M12 21.5s-7.5-5.8-7.5-11.5a7.5 7.5 0 0 1 15 0c0 5.7-7.5 11.5-7.5 11.5z" />
      <circle cx="12" cy="10" r="2.8" />
    </>
  ),
};
const Ic = ({ name }: { name: keyof typeof ICONS }) => (
  <span className="ic">
    <svg viewBox="0 0 24 24" aria-hidden>
      {ICONS[name]}
    </svg>
  </span>
);

/** The client's 3 × 4 in packing slip: logo, date, courier ID + QR, customer, items, delivery, total. */
function PackingSlip({ o, store }: { o: PanelOrderDetail; store: PublicStoreSettings }) {
  const cn = o.courier?.consignmentId ?? null;
  const date = new Date(o.createdAt).toLocaleDateString('en-GB', {
    timeZone: 'Asia/Dhaka',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const shown = o.items.slice(0, SLIP_ITEMS);
  const more = o.items.length - shown.length;
  return (
    <div className="pk">
      <div className="b">
        <div className="hd">
          <div className="hl">
            <div className="logo">
              {store.logo ? <img src={store.logo} alt={store.name} /> : <b>{store.name}</b>}
            </div>
            <div className="ids">
              <div>
                <span className="k">Invoice</span>
                <span className="v" style={{ fontWeight: 600 }}>
                  {date}
                </span>
              </div>
              <div>
                <span className="k">{cn ? `${o.courier!.name} ID` : 'Order'}</span>
                <span className="v" style={cn ? undefined : { fontSize: 9 }}>
                  {cn ?? o.number}
                </span>
              </div>
            </div>
          </div>
          <div className="qr">
            <Qr value={cn ?? o.number} />
          </div>
        </div>

        <div className="to">
          <div className="r">
            <div className="f">
              <Ic name="user" />
              <span className="nm">{o.customerName}</span>
            </div>
            <div className="f" style={{ flex: 'none' }}>
              <Ic name="phone" />
              <span className="ph">{o.phone}</span>
            </div>
          </div>
          <div className="f top">
            <Ic name="pin" />
            <span className="ad">
              {o.address}
              {o.district && !o.address.toLowerCase().includes(o.district.toLowerCase())
                ? `, ${o.district}`
                : ''}
            </span>
          </div>
        </div>

        <div className="its">
          <div className="row th">
            <span>ITEM</span>
            <span>QTY</span>
            <span>PRICE</span>
          </div>
          {shown.map((i, k) => (
            <div className="row" key={k}>
              <div className="in">
                <b>{i.name}</b>
                {i.variantTitle || i.bundleTitle ? (
                  <small>{[i.variantTitle, i.bundleTitle].filter(Boolean).join(' · ')}</small>
                ) : null}
              </div>
              <span className="q">{i.quantity}</span>
              <span className="p">{tk(i.unitPrice * i.quantity)}</span>
            </div>
          ))}
          {more > 0 ? (
            <div className="row">
              <div className="in">
                <small>
                  + {more} more item{more > 1 ? 's' : ''}
                </small>
              </div>
              <span className="q"></span>
              <span className="p"></span>
            </div>
          ) : null}
        </div>

        <div className="ft">
          <div>
            <span>DELIVERY CHARGE</span>
            <b style={{ fontWeight: 700 }}>{tk(o.delivery)}</b>
          </div>
          <div>
            <span>{o.advance ? 'COD' : 'SUB TOTAL'}</span>
            <b>{tk(o.advance ? o.due : o.total)}</b>
          </div>
        </div>
      </div>
    </div>
  );
}

async function Sheets({
  searchParams,
}: {
  searchParams: PageProps<'/admin/print'>['searchParams'];
}) {
  const sp = await searchParams;
  await connection(); // request time: the store settings cache is short-lived
  const store = await getStoreSettings();
  const panel = await adminApi<PanelSettings>('/settings/panel').catch(() => null);
  const type = sp.type === 'slip' ? 'slip' : 'invoice';
  const size: Size = typeof sp.size === 'string' && sp.size in SIZES ? (sp.size as Size) : '3x4';
  const numbers = String(sp.numbers ?? '')
    .split(',')
    .filter((n) => /^[A-Z]{2}\d{6}[A-Z0-9]{5}$/.test(n))
    .slice(0, 200);
  const orders = (
    await Promise.all(
      numbers.map((n) => adminApi<PanelOrderDetail>(`/order-panel/orders/${n}`).catch(() => null)),
    )
  ).filter((o): o is PanelOrderDetail => o !== null);
  const base = `/admin/print?type=slip&numbers=${numbers.join(',')}`;
  const noCn = orders.filter((o) => !o.courier?.consignmentId).length;

  return (
    <div className="pr">
      {type === 'slip' && size === '3x4' ? <style>{'@page{size:3in 4in;margin:0}'}</style> : null}
      <div className="bar">
        {type === 'slip'
          ? (Object.keys(SIZES) as Size[]).map((s) => (
              <a key={s} href={`${base}&size=${s}`} className={s === size ? 'on' : ''}>
                {SIZES[s]}
              </a>
            ))
          : null}
        {type === 'slip' && noCn ? (
          <span style={{ color: '#a8690f', fontWeight: 600 }}>{noCn} without courier CN</span>
        ) : null}
        <PrintButton label={type === 'slip' ? 'Print slips' : 'Print invoices'} />
        <MarkPrinted
          numbers={orders
            .filter((o) => o.courier?.consignmentId && !o.courier.printedAt)
            .map((o) => o.number)}
        />
      </div>
      {!orders.length ? (
        <p className="muted" style={{ textAlign: 'center' }}>
          No orders to print.
        </p>
      ) : null}
      {type === 'invoice' ? (
        orders.map((o) => (
          <Invoice key={o.number} o={o} store={store} note={panel?.invoiceNote ?? ''} />
        ))
      ) : (
        <div className={`slips sz-${size}`}>
          {orders.map((o) =>
            size === '3x4' ? (
              <PackingSlip key={o.number} o={o} store={store} />
            ) : (
              <Slip key={o.number} o={o} store={store} />
            ),
          )}
        </div>
      )}
    </div>
  );
}

/** Invoices and parcel slips for one or many orders (order panel "Invoices" / "Slips"). */
export default function PrintPage({ searchParams }: PageProps<'/admin/print'>) {
  return (
    <>
      <style>{CSS}</style>
      <Suspense fallback={null}>
        <Sheets searchParams={searchParams} />
      </Suspense>
    </>
  );
}
