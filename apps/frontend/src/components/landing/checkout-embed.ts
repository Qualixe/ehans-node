import { LANDING_CHECKOUT_SHORTCODE } from '@ehans/shared';
import type { LandingOptionValue } from './variant-options';

/**
 * Landing pages → Custom HTML: the admin's own page runs in a sandboxed frame (no access to the
 * shop's cookies, storage or API), and its [checkout] shortcode becomes this order form: the
 * client's landing design's checkout section (same markup, its CSS scoped under .ehc). The form
 * asks the page around the frame (landing-html.tsx) for prices, payment numbers and to place the
 * order, by postMessage, so prices, stock and orders stay on the API.
 */

/** One package card: a bundle, a variant, or the product itself. */
export interface EmbedPack {
  key: string;
  /** pieces sent for this card (bundles: the bundle size; else 1, the quantity box decides) */
  qty: number;
  /** set when the card is a variant */
  variantId: string | null;
  title: string;
  sub: string | null;
  badge: string | null;
  price: number;
  compareAt: number | null;
  img: string | null;
  /** bundles without a package picture of their own: show the chosen option's picture when it has one */
  vImg?: boolean;
  soldOut: boolean;
}

/** The order bump's choices in the custom HTML form. */
export interface EmbedBumpPick {
  /** the product name without the option */
  base: string;
  /** in-stock options (empty without options) */
  variants: { id: string; title: string; img: string | null; stock: number }[];
  /** Bundle & Save packs of 2+ pieces */
  packs: { qty: number; title: string }[];
  /** "1 piece" label (the product's one-piece bundle name) */
  single: string;
  /** `${variantId ?? ''}|${pieces}` → [price, crossed-out price] */
  prices: Record<string, [number, number]>;
  /** the offer's own option */
  variantId: string | null;
  /** pieces on the shelf of a product without options */
  stock: number;
}

/** What the order form shows (prices are display only; the API prices the order). */
export interface EmbedConfig {
  cta: string;
  productName: string;
  packs: EmbedPack[];
  /** the card picked first */
  packKey: string;
  /** bundles on a product with options: the option buttons above the fields */
  variants: { id: string; title: string; stock: number; opts: string[]; img?: string | null }[];
  /** per option its values, shown as buttons, colours or pictures (as the product page) */
  options: LandingOptionValue[][];
  /** the options' names: each row gets its own heading when there is more than one */
  optionNames: string[];
  variantId: string | null;
  /** cards are bundles (sizes) rather than variants / the product */
  bundles: boolean;
  /** a plain product without bundles: the quantity box */
  qtyBox: boolean;
  maxQty: number;
  upsell: {
    name: string;
    price: number;
    compareAt: number | null;
    image: string | null;
    /** the line under it (Store settings' order bump text) */
    note?: string;
    /** the order bump's variants and packs to pick from (display prices; the API prices it) */
    pick?: EmbedBumpPick | null;
  } | null;
  districts: { key: string; bn: string; name: string }[];
  /** Store settings' delivery charges (the hint under the district box) */
  charges: { inside: number; outside: number };
  /** heading of the section when the page has none of its own */
  heading: boolean;
}

/** The [checkout] mount point. */
export const EMBED_MOUNT_ID = 'ehans-checkout';

const STYLE =
  '.ehc{font-family:"Figtree","Hind Siliguri",system-ui,sans-serif;color:var(--ink);line-height:1.55;-webkit-font-smoothing:antialiased;text-align:left}.ehc *{box-sizing:border-box}.ehc img{display:block;max-width:100%;height:auto}.ehc button{font:inherit;cursor:pointer}.ehc a{color:inherit}.ehc .cb-list li b{font-weight:700}.ehc .cb-list[hidden],.ehc [hidden]{display:none!important}.ehc{--brand:var(--ehc-brand,#ff5554);--brand-d:#e04443;--ink:#1c1f24;--muted:#5d636d;--cream:#faf7f3;--soft:#f5f5f6;--line:#ebebee;--green:#16a34a;--green-d:#15803d;--yellow:#ffd43b;--r:16px}\n.ehc{margin:0;font-family:"Figtree","Hind Siliguri",system-ui,sans-serif;color:var(--ink);background:#fff;line-height:1.55;-webkit-font-smoothing:antialiased}\n.ehc .num{font-family:"Figtree","Hind Siliguri",system-ui,sans-serif;font-variant-numeric:tabular-nums}\n.ehc .wrap{max-width:1160px;margin:0 auto;padding:0 18px}\n.ehc .hidden{display:none!important}\n.ehc .btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;border:0;border-radius:14px;min-height:54px;padding:0 24px;font-size:17px;font-weight:700;text-decoration:none;transition:transform .15s,box-shadow .2s,background .2s}\n.ehc .btn svg{width:18px;height:18px}\n.ehc .satin{position:relative;overflow:hidden}\n.ehc .satin::after{content:"";position:absolute;top:0;bottom:0;left:-45%;width:35%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.4),transparent);transform:skewX(-18deg);animation:ehc-satin 3.4s ease-in-out infinite;pointer-events:none}\n@keyframes ehc-satin{0%,55%{left:-45%}100%{left:135%}}\n.ehc .sec-h{text-align:center;max-width:660px;margin:0 auto 26px}\n.ehc .sec-h h2{font-size:25px;line-height:1.3;margin:0 0 8px}\n.ehc .sec-h p{margin:0;color:var(--muted);font-size:15px}\n.ehc .order{padding:44px 0;background:var(--cream);scroll-margin-top:70px;border-top:1px solid #efe9e2}\n.ehc .co-pill{display:inline-flex;align-items:center;gap:6px;background:var(--brand);color:#fff;font-size:13px;font-weight:700;border-radius:999px;padding:5px 14px;margin-bottom:10px}\n.ehc .co-pill svg{width:15px;height:15px}\n.ehc .o-grid{display:grid;gap:16px}\n.ehc .card{background:#fff;border:1px solid #f1eeea;border-radius:20px;padding:18px;box-shadow:0 8px 26px rgba(120,100,80,.07)}\n.ehc .card.sum{scroll-margin-top:80px}\n.ehc .lbl{font-size:15px;font-weight:700;margin:0 0 10px;display:flex;align-items:center;gap:8px}\n.ehc .lbl i{width:22px;height:22px;border-radius:50%;background:var(--ink);color:#fff;font:700 12px "Figtree",sans-serif;font-style:normal;display:grid;place-items:center}\n.ehc .packs{display:grid;gap:14px;margin-bottom:22px;padding-top:4px}\n.ehc .pack{position:relative;display:flex;align-items:center;gap:12px;width:100%;min-height:72px;padding:10px 14px 10px 12px;border:1px solid #e4e1de;border-radius:10px;background:#f6f5f4;text-align:left;color:var(--ink);transition:border-color .15s,background .15s}\n.ehc .pack:hover{border-color:#d4d0cc}\n.ehc .pack.on{border-color:#ff8584;background:#fff6f6}\n.ehc .pack .dot{width:22px;height:22px;border-radius:50%;border:1.5px solid #8f8f96;background:#fff;flex:none;display:grid;place-items:center}\n.ehc .pack .dot::after{content:"";width:12px;height:12px;border-radius:50%;background:transparent}\n.ehc .pack.on .dot{border:2px solid var(--brand)}\n.ehc .pack.on .dot::after{background:var(--brand)}\n.ehc .pack img{width:46px;height:46px;border-radius:8px;object-fit:cover;flex:none;background:#fff}\n.ehc .pack .t{flex:1;min-width:0;line-height:1.3}\n.ehc .pack .nm{display:flex;align-items:center;flex-wrap:wrap;gap:4px 8px;font-size:16.5px;font-weight:500}\n.ehc .pack .sv{font-size:12.5px;font-weight:700;color:#fff;background:var(--brand);border-radius:5px;padding:1px 7px;line-height:1.5;white-space:nowrap}\n.ehc .pack .sub{display:block;margin-top:0;font-size:10.5px;color:#8d929b}\n.ehc .pack .sub b{font-weight:500;color:var(--green-d)}\n.ehc .pack .p{text-align:right;line-height:1.25;flex:none}\n.ehc .pack .p s{display:block;font-size:13px;color:#f07d7c}\n.ehc .pack .p b{display:block;font-size:18px;font-weight:700}\n.ehc .pack .ptag{position:absolute;top:-12px;right:10px;display:inline-flex;align-items:center;gap:4px;background:#221e1b;color:#fff;font-size:12px;font-weight:700;line-height:1;border-radius:6px;padding:5px 9px;white-space:nowrap;animation:none;clip-path:none;transform:none}\n.ehc .pack .ptag::before{display:none}\n.ehc .pack .ptag svg{width:12px;height:12px;color:#ffb020}\n.ehc .fields{display:grid;gap:12px}\n.ehc .fields label{display:grid;gap:5px;font-size:14px;font-weight:600}\n.ehc .fields input,.ehc .fields textarea{font:inherit;font-size:16px;font-weight:400;border:1px solid #dedee2;border-radius:12px;padding:12px 14px;min-height:50px;width:100%;color:var(--ink);background:#fff}\n.ehc .fields textarea{resize:vertical;min-height:74px}\n.ehc .fields input:focus,.ehc .fields textarea:focus{outline:none;border-color:var(--brand);box-shadow:0 0 0 3px rgba(255,85,84,.12)}\n.ehc .fields .bad{border-color:#e5484d}\n.ehc .inp{position:relative;display:block}\n.ehc .inp>svg{position:absolute;left:11px;top:11px;width:28px;height:28px;padding:7px;box-sizing:border-box;border-radius:8px;background:#fff3f2;color:#e5615f;stroke-width:2;pointer-events:none;transition:background .15s,color .15s}\n.ehc .inp:focus-within>svg{background:#ffe6e5;color:var(--brand-d)}\n.ehc .inp input{padding-left:50px}\n.ehc .inp>svg.chev{left:auto;right:12px;top:16px;width:18px;height:18px;padding:0;border-radius:0;background:none;color:#9a9fa7}\n.ehc .inp:focus-within>svg.chev{background:none;color:#9a9fa7}\n.ehc .cb{position:relative}\n.ehc .cb input{padding-right:40px}\n.ehc .cb-list{position:absolute;left:0;right:0;top:calc(100% + 6px);z-index:25;margin:0;padding:6px;list-style:none;background:#fff;border:1px solid #e4e4e8;border-radius:12px;box-shadow:0 14px 32px rgba(28,31,36,.12);max-height:248px;overflow:auto;overscroll-behavior:contain}\n.ehc .cb-list li{display:flex;justify-content:space-between;align-items:center;gap:10px;min-height:42px;padding:6px 12px;border-radius:8px;font-size:15px;font-weight:500;cursor:pointer}\n.ehc .cb-list li small{font:500 12px "Figtree",sans-serif;color:#9a9fa7}\n.ehc .cb-list li.act{background:#fff3f2;color:#c93a39}\n.ehc .cb-list li.none{cursor:default;color:#8d929b;font-size:14px}\n.ehc .dchip{position:absolute;right:38px;top:50%;transform:translateY(-50%);display:inline-flex;align-items:center;gap:4px;font-size:12.5px;font-weight:600;line-height:1;color:var(--green-d);background:#e9f7ee;border-radius:999px;padding:6px 10px;white-space:nowrap;pointer-events:none}\n.ehc .dchip:empty,.ehc .cb.open .dchip{display:none}\n.ehc .dchip svg{width:13px;height:13px}\n.ehc .dchip b{font-family:"Figtree",sans-serif}\n.ehc .dchip.wait{color:#8a5a00;background:#fff4d6}\n.ehc .inp input.chip-on{padding-right:180px}\n.ehc .cb.open input.chip-on{padding-right:40px}\n.ehc .qcp-toggle{display:inline-flex;align-items:center;gap:6px;margin:6px 0 14px;padding:0;border:0;background:none;color:var(--brand-d);font:inherit;font-size:14px;font-weight:600;cursor:pointer}.ehc .qcp-toggle .qcp-ic{width:auto;height:auto;background:none;color:inherit}.ehc .qcp-toggle .qcp-ic svg{width:15px;height:15px}\n.ehc .qcp-toggle:hover{text-decoration:underline}\n.ehc .qcp-ic{flex:none;display:grid;place-items:center;width:30px;height:30px;border-radius:50%;background:#ffe6e5;color:#e5615f}\n.ehc .qcp-ic svg{width:16px;height:16px}\n.ehc .qcp{margin:6px 0 14px}\n.ehc .qcp-row{display:flex;align-items:center;gap:6px;padding:5px 5px 5px 7px;border:1.5px solid #e4e4e8;border-radius:14px;background:#fff;transition:border-color .15s,box-shadow .15s}\n.ehc .qcp-row:focus-within{border-color:var(--brand);box-shadow:0 0 0 3px rgba(255,85,84,.12)}\n.ehc .qcp-row.bad{border-color:#e5484d}\n.ehc .qcp .qcp-row input{flex:1;min-width:0;height:40px;padding:0 4px;border:0;outline:0;background:none;box-shadow:none;font:inherit;font-size:15px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--ink)}\n.ehc .qcp .qcp-row input::placeholder{font-weight:400;letter-spacing:0;text-transform:none;color:#9a9fa7}\n.ehc .qcp-x{flex:none;width:28px;height:28px;display:grid;place-items:center;padding:0;border:0;border-radius:50%;background:#f3f3f5;color:#80858e;cursor:pointer;transition:background .15s,color .15s}\n.ehc .qcp-x svg{width:13px;height:13px}\n.ehc .qcp-x:hover{background:#ffe6e5;color:var(--brand-d)}\n.ehc .qcp-apply{flex:none;height:40px;padding:0 20px;border:0;border-radius:10px;background:var(--brand);color:#fff;font:inherit;font-size:14px;font-weight:700;cursor:pointer;transition:background .15s}\n.ehc .qcp-apply:hover:not(:disabled){background:var(--brand-d)}\n.ehc .qcp-apply:disabled{background:#ffc4c3;cursor:not-allowed}\n.ehc .qcp-err{margin:6px 4px 0;font-size:13px;color:#b42318}\n.ehc .qcp-on{display:flex;align-items:center;gap:10px;margin:6px 0 14px;padding:7px 7px 7px 7px;border:1.5px dashed var(--green);border-radius:14px;background:#f2faf5}\n.ehc .qcp-on .qcp-ic{background:#dcf3e5;color:var(--green-d)}\n.ehc .qcp-on p{flex:1;min-width:0;margin:0;line-height:1.3}\n.ehc .qcp-on b{display:block;font-size:14px;letter-spacing:.08em;color:var(--green-d)}\n.ehc .qcp-on small{display:block;font-size:12.5px;color:var(--muted)}\n.ehc .add-note{justify-self:start;border:0;background:none;padding:0;font:inherit;font-size:14px;font-weight:600;color:var(--brand-d);cursor:pointer}\n.ehc .inp.has-x input{padding-right:48px}\n.ehc .inp-x{position:absolute;top:50%;right:11px;transform:translateY(-50%);width:28px;height:28px;display:grid;place-items:center;padding:0;border:0;border-radius:50%;background:#f3f3f5;color:#80858e;cursor:pointer;transition:background .15s,color .15s}\n.ehc .inp-x svg{width:13px;height:13px}\n.ehc .inp-x:hover{background:#ffe6e5;color:var(--brand-d)}\n.ehc .c-hint{margin:-6px 0 0 4px;font-size:11.5px;color:#8d929b;opacity:.75;line-height:1.4}\n.ehc .c-hint svg{width:15px;height:15px;color:#e5615f;flex:none;margin-top:1px}\n.ehc .c-hint b{font-weight:600;color:inherit}\n.ehc .pend{font-size:13.5px;color:#b8302f;font-weight:500}\n.ehc .sum h3{font-size:16px;margin:0 0 12px}\n.ehc .rows{display:grid;gap:9px;font-size:15px}\n.ehc .row{display:flex;justify-content:space-between;gap:12px}\n.ehc .row.add{color:var(--green-d)}\n.ehc .row.tot{border-top:1px dashed #dcdce0;padding-top:10px;font-weight:700;font-size:18px}\n.ehc .row.tot .num{color:var(--brand)}\n.ehc .err{margin-top:12px;color:#b42318;background:#fff1f1;border-radius:10px;padding:10px 12px;font-size:14px}\n.ehc .btn-red{background:var(--brand);color:#fff;box-shadow:0 8px 20px rgba(255,85,84,.22)}\n.ehc .btn-red:hover{background:var(--brand-d);transform:translateY(-1px);box-shadow:0 12px 26px rgba(255,85,84,.3)}\n.ehc .submit{width:100%;margin-top:14px;min-height:58px;font-size:18px;border-radius:10px}@media (max-width:600px){.ehc .submit{min-height:50px;font-size:16px;border-radius:8px}}\n.ehc .note{margin:10px 0 0;text-align:center;color:#8d929b;font-size:13px}\n.ehc .bump{position:relative;margin-top:16px;border-radius:14px;background:#fffaf9;border:2px solid transparent;transition:background .2s,border-color .2s}\n.ehc .bump.on{background:#f2faf5;border-color:var(--green)}\n.ehc .ants{position:absolute;inset:-2px;width:calc(100% + 4px);height:calc(100% + 4px);pointer-events:none;overflow:visible}\n.ehc .ants rect{width:calc(100% - 2px);height:calc(100% - 2px);fill:none;stroke:rgba(255,85,84,.5);stroke-width:2;stroke-dasharray:7 6;animation:ehc-ants 1.6s linear infinite}\n.ehc .bump.on .ants{display:none}\n@keyframes ehc-ants{to{stroke-dashoffset:-26}}\n@keyframes ehc-zoom{50%{transform:scale(1.06)}}\n.ehc .bump b{display:block;font-size:14.5px;font-weight:600;line-height:1.35}\n.ehc .bump-body{display:flex;gap:12px;align-items:center;padding:12px 12px 10px}\n.ehc .bump-img{flex:none;width:84px;height:84px;border-radius:10px;overflow:hidden;background:var(--soft)}\n.ehc .bump-img img{width:100%;height:100%;object-fit:cover;animation:ehc-zoom 4s ease-in-out infinite}\n.ehc .bump-act{padding:0 12px 12px}\n.ehc .bump-yes{width:100%;min-height:46px;display:flex;align-items:center;gap:12px;padding:10px 14px;border-radius:10px;background:#fff;color:#c93a39;border:1.5px solid var(--brand);font-size:15px;font-weight:600}\n.ehc .bump-yes:hover{background:#fff6f5}\n.ehc .bump-yes .box{width:20px;height:20px;border:2px solid var(--brand);border-radius:5px;flex:none}\n.ehc .bump-done{display:flex;align-items:center;gap:8px}\n.ehc .bump-done span{flex:1;min-height:42px;display:flex;align-items:center;gap:6px;padding:0 12px;border-radius:10px;background:#e8f6ee;color:var(--green-d);font-size:14px;font-weight:600}\n.ehc .bump-done svg{width:16px;height:16px}\n.ehc .bump-rm{min-height:42px;padding:0 12px;display:inline-flex;align-items:center;gap:5px;border-radius:10px;border:1px solid #dcdce0;background:#fff;color:#6b7079;font-size:13px}\n.ehc .bump-rm:hover{border-color:#c93a39;color:#c93a39}\n.ehc .bump-rm svg{width:13px;height:13px}\n.ehc .bp{display:flex;align-items:baseline;gap:6px;margin:4px 0}\n.ehc .bp s{color:#8d929b;font-size:13px}\n.ehc .bp strong{color:var(--brand);font-size:16px}\n.ehc .bump small{font-size:12px;color:#6b7079}\n.ehc .bump-pick{padding:0 12px 10px}\n.ehc .bump-opts{display:flex;flex-wrap:wrap;gap:8px}\n.ehc .bump-opts+.bump-opts{margin-top:8px}\n.ehc .bump-opts button{display:inline-flex;flex-direction:column;align-items:center;gap:1px;min-height:36px;padding:6px 12px;border:1.5px solid #e6dede;border-radius:10px;background:#fff;font-size:13px;font-weight:600;line-height:1.25;color:var(--ink);cursor:pointer}\n.ehc .bump-opts button small{font-size:12px;font-weight:700;color:#c93a39}\n.ehc .bump-opts button.on{border-color:#c93a39;background:#fff1f0;box-shadow:0 0 0 1px #c93a39}\n.ehc .bump-opts button:disabled{opacity:.45;cursor:not-allowed}\n.ehc .pays{display:grid;grid-template-columns:1fr 1fr;gap:8px}\n.ehc .pay{position:relative;display:flex;align-items:center;gap:10px;min-height:56px;padding:10px 12px;border:1px solid #e4e1de;border-radius:12px;background:#f6f5f4;cursor:pointer}\n.ehc .pay.full{grid-column:1/-1}\n.ehc .pay input{position:absolute;opacity:0}\n.ehc .pay .dot{width:20px;height:20px;border-radius:50%;border:1.5px solid #8f8f96;background:#fff;flex:none;display:grid;place-items:center}\n.ehc .pay .dot::after{content:"";width:10px;height:10px;border-radius:50%}\n.ehc .pay.on{border-color:#ff8584;background:#fff6f6}\n.ehc .pay.on .dot{border:2px solid var(--brand)}\n.ehc .pay.on .dot::after{background:var(--brand)}\n.ehc .pay b{display:block;font-size:15px;font-weight:600;line-height:1.3}\n.ehc .pay small{font-size:12.5px;color:var(--muted)}\n.ehc .pay input:focus-visible+.dot{outline:2px solid var(--brand);outline-offset:2px}\n.ehc .pay .pn{flex:1}\n.ehc .pm-logo{font-weight:700;font-size:15px;line-height:1;white-space:nowrap}\n.ehc .pm-logo.bk{color:#e2136e}\n.ehc .pm-logo.ng{color:#ec1c24}\n.ehc .pay:has(.pm-brand){justify-content:center;padding-left:40px;padding-right:40px}\n.ehc .pay:has(.pm-brand) .dot{position:absolute;left:12px;top:50%;margin-top:-10px}\n.ehc .pay.full .pn{display:flex;align-items:center;justify-content:space-between;gap:6px 10px;flex-wrap:wrap}\n.ehc .pay.full .pn small{display:inline-flex;align-items:center;padding:4px 10px;border-radius:999px;background:#e9f7ee;color:#15803d;font-size:12.5px;font-weight:600;line-height:1.3;white-space:nowrap}\n.ehc .pay .pm-brand{flex:0 1 auto;justify-content:center}\n.ehc .pay .pm-brand{flex:0 1 auto;display:flex;align-items:center;justify-content:center;gap:10px;min-width:0}\n.ehc .pay .pm-brand b{font-size:15px;font-weight:600}\n.ehc .pay .pm-wide{display:block;height:30px;width:auto;max-width:100%;object-fit:contain}\n.ehc .pay .pm-ic{width:30px;height:30px;flex:none;border-radius:7px;overflow:hidden}\n.ehc .pay .pm-ic img{display:block;width:100%;height:100%;object-fit:contain}\n.ehc .pm-logo img{display:block;height:26px;width:auto;max-width:72px;object-fit:contain;border-radius:5px}\n.ehc .wal-h .pm-logo img{height:34px;max-width:84px}\n.ehc .wal{margin-top:10px;border:1px solid #ece8e3;border-top:3px solid var(--wc,#e2136e);border-radius:14px;padding:14px;background:#fff}\n.ehc .wal.ng{--wc:#ec1c24}\n@media (max-width:420px){.ehc .wal{padding:12px}}\n.ehc .cp{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-height:36px;min-width:68px;padding:0 10px;flex:none;border:1px solid #e2dfdb;border-radius:8px;background:#fff;color:var(--ink);font-size:13px;font-weight:600}\n.ehc .cp svg{width:14px;height:14px}\n.ehc .cp.done{border-color:#bfe6cd;color:var(--green-d)}\n.ehc .sep{height:1px;background:var(--line);margin:20px -16px}\n@media (min-width:900px){.ehc .sep{margin:22px -26px}}\n.ehc .row.tot small{display:block;font-size:12px;font-weight:500;color:#8d929b}\n.ehc .pend{font-size:13.5px;color:#b8302f;font-weight:500}\n.ehc .sum .items{display:grid;gap:12px;margin-bottom:14px}\n.ehc .sum .it{display:flex;align-items:center;gap:12px}\n.ehc .sum .it .th{position:relative;width:52px;height:52px;border-radius:10px;background:#fff;border:1px solid var(--line);flex:none}\n.ehc .sum .it .th img{width:100%;height:100%;object-fit:cover;border-radius:10px}\n.ehc .sum .it .q{position:absolute;top:-6px;right:-6px;min-width:20px;height:20px;border-radius:999px;background:var(--ink);color:#fff;font:700 11px "Figtree",sans-serif;display:grid;place-items:center;padding:0 5px}\n.ehc .sum .it .nm{flex:1;font-size:14.5px;font-weight:500;line-height:1.35}\n.ehc .sum .it .nm small{display:block;font-size:12.5px;color:var(--muted)}\n.ehc .sum .it .pr{font-weight:700;font-size:15px}\n.ehc .sum .it .rm{width:30px;height:30px;flex:none;border:0;border-radius:8px;background:none;color:#9a9fa7;display:grid;place-items:center}\n.ehc .sum .it .rm:hover{background:#fff1f0;color:var(--brand)}\n.ehc .sum .it .rm svg{width:15px;height:15px}\n.ehc .sum .it .rm.ghost{visibility:hidden}\n.ehc .sum .items:not(:has(.rm:not(.ghost))) .rm.ghost{display:none}\n.ehc .sum .rows{border-top:1px solid var(--line);padding-top:14px}\n.ehc .sum .row{align-items:baseline}\n.ehc .sum .row>span:first-child{color:var(--muted)}\n.ehc .sum .row.disc,.ehc .sum .row.disc>span:first-child{color:var(--green-d)}\n.ehc .sum .row.tot{border-top:1px dashed #dcdce0;padding-top:12px;margin-top:2px;font-size:17px;align-items:center}\n.ehc .sum .row.tot>span:first-child{color:var(--ink)}\n.ehc .sum .row.tot .num{font-size:22px}\n.ehc .ptag{position:absolute;top:-15px;right:14px;z-index:2;background:var(--yellow);color:#1a1410;font-weight:700;font-size:12.5px;line-height:1;padding:7px 12px 7px 22px;clip-path:polygon(12px 0,100% 0,100% 100%,12px 100%,0 50%);transform-origin:12px 50%;animation:ehc-swing 3s ease-in-out infinite;white-space:nowrap}\n.ehc .ptag::before{content:"";position:absolute;left:11px;top:50%;width:6px;height:6px;margin-top:-3px;border-radius:50%;background:#fff}\n@keyframes ehc-swing{0%,100%{transform:rotate(0)}50%{transform:rotate(-4deg)}}\n@keyframes ehc-fade{from{opacity:0;transform:translateY(6px)}}\n.ehc .fade{animation:ehc-fade .25s ease both}\n@media (min-width:900px){.ehc .wrap{padding:0 32px}.ehc .sec-h{margin-bottom:40px}.ehc .sec-h h2{font-size:34px}.ehc .sec-h p{font-size:16.5px}.ehc .order{padding:72px 0}.ehc .o-grid{grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:28px;align-items:start}.ehc .card{padding:26px}.ehc .sum{position:sticky;top:94px}}\n@media (max-width:380px){.ehc .pack img{display:none}}\n@media (prefers-reduced-motion:reduce){.ehc *,.ehc *::before,.ehc *::after{animation:none!important;transition:none!important}}.ehc .vopts{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 16px}.ehc .vopts button{min-height:42px;padding:0 16px;border:1.5px solid #e4e4e8;border-radius:12px;background:#fff;font:inherit;font-size:14.5px;font-weight:600;color:var(--ink);cursor:pointer}.ehc .vopts button.on{border-color:var(--brand);background:#fff3f2;color:#c93a39}.ehc .vopts button:disabled{opacity:.45;cursor:not-allowed;text-decoration:line-through}.ehc .vopts button.sw{width:42px;height:42px;min-height:42px;padding:3px;border-radius:50%}.ehc .vopts button.sw .s{display:block;width:100%;height:100%;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(0,0,0,.12)}.ehc .vopts button.sw.on{border-width:2px;padding:2px;background:#fff}.ehc .vopts button.im{width:62px;height:62px;min-height:62px;padding:2px;overflow:hidden}.ehc .vopts button.im img{display:block;width:100%;height:100%;object-fit:cover;border-radius:9px}.ehc .vopts button.im.on{border-width:2px;padding:1px;background:#fff}.ehc .vopts button.sw:disabled,.ehc .vopts button.im:disabled{text-decoration:none}.ehc .qty{display:inline-flex;align-items:center;border:1.5px solid #e4e4e8;border-radius:12px;overflow:hidden;margin:0 0 16px}.ehc .qty button{width:44px;height:44px;border:0;background:#f5f5f6;font-size:20px;font-weight:700;color:var(--ink);cursor:pointer}.ehc .qty button:disabled{opacity:.4;cursor:not-allowed}.ehc .qty b{min-width:46px;text-align:center;font-size:17px}.ehc .pack:disabled{opacity:.5;cursor:not-allowed}.ehc .submit:disabled{opacity:.75;cursor:wait}.ehc .cp:disabled{opacity:.5}\n.ehc .otp{margin-top:12px;padding:12px;border:1px solid #f1d9d8;border-radius:12px;background:#fff8f7}\n.ehc .otp p{margin:0 0 8px;font-size:13.5px;color:var(--muted)}\n.ehc .otp-row{display:flex;gap:8px}\n.ehc .otp-row .inp{flex:1;min-width:0}\n.ehc .otp-row input{font:inherit;font-size:16px;font-weight:600;letter-spacing:.2em;border:1px solid #dedee2;border-radius:12px;padding:12px 14px 12px 50px;min-height:50px;width:100%;color:var(--ink);background:#fff}\n.ehc .otp-row input::placeholder{letter-spacing:normal;font-weight:400}\n.ehc .otp-row input:focus{outline:none;border-color:var(--brand);box-shadow:0 0 0 3px rgba(255,85,84,.12)}\n.ehc .otp-row input.bad{border-color:#e5484d}\n.ehc .otp-btn{flex:none;min-height:50px;padding:0 16px;border:0;border-radius:12px;background:var(--ink);color:#fff;font-size:14.5px;font-weight:700}\n.ehc .otp-btn:disabled{opacity:.55;cursor:not-allowed}\n.ehc .otp .otp-note{margin:8px 0 0;font-size:13px;color:var(--green-d)}\n.ehc .otp .otp-note.bad{color:#b42318}';

/** The order form (plain JS in the frame; talks to the parent page by postMessage). */
const SCRIPT = String.raw`(function(){
var C=window.__EHC,P=window.parent,seq=0,wait={},PCS=0;
function ask(m,cb){m.id=++seq;wait[m.id]=cb;P.postMessage(m,'*')}
window.addEventListener('message',function(e){if(e.source!==P)return;var d=e.data;if(d&&d.t==='ehc:reply'&&wait[d.id]){var cb=wait[d.id];delete wait[d.id];cb(d)}});
// links leave the frame for the real tab (the frame is a sandbox); #anchors scroll in place
// (a sandboxed srcdoc frame can't navigate to about:srcdoc#x: it would show an error page)
document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[href]');if(!a)return;var h=a.getAttribute('href')||'';if(h.charAt(0)==='#'){e.preventDefault();var id=h.slice(1),t=null;try{t=id?document.getElementById(decodeURIComponent(id)):null}catch(_){}if(t)t.scrollIntoView({behavior:'smooth',block:'start'});else if(!id||id==='top')window.scrollTo({top:0,behavior:'smooth'});return}if(/^javascript:/i.test(h))return;if(!a.target)a.target='_top'},true);
var tk=function(n){return'৳'+Math.round(n).toLocaleString('en-US')};
var brand=function(w){return w.cls==='ng'?'<span class="pm-brand"><img class="pm-wide" src="/assets/payments/nagad.png" alt="Nagad"></span>':'<span class="pm-brand"><span class="pm-ic">'+logo(w)+'</span><b>'+esc(w.name)+'</b></span>'};
var logo=function(w){return '<img src="/assets/payments/'+(w.cls==='ng'?'nagad-icon':'bkash')+'.png" alt="'+esc(w.bn)+'">'};
var esc=function(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})};
var en=function(v){return v.replace(/[০-৯]/g,function(d){return d.charCodeAt(0)-0x09E6})};
var phone=function(v){return en(v).replace(/[\s-]/g,'').replace(/^\+?88(?=01)/,'')};
var okPhone=function(v){return/^01[3-9]\d{8}$/.test(phone(v))};
var ic=function(d,w){return'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(w||1.9)+'" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+d+'</svg>'};
var CHECK=ic('<path d="M20 6 9 17l-5-5"/>',3),X=ic('<path d="M18 6 6 18M6 6l12 12"/>',2.4),XS=ic('<path d="M18 6 6 18M6 6l12 12"/>',2.2);
var BOLT='<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13 2 3 14h8l-1 8 10-12h-8l1-8z"/></svg>';
var COPY=ic('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',2);
var first=C.packs.filter(function(p){return p.key===C.packKey})[0]||C.packs[0];
var S={pack:first?first.key:'',variantId:C.variantId,qty:1,upsell:false,bv:null,bq:1,district:'',distByHand:false,quote:null,qerr:null,pay:'cod',wallets:[],trx:'',copied:null,placing:false,err:null,bad:null,otpSent:null,otpWait:0,otpSending:false,otpMsg:null,coupon:null,qcode:null,cOpen:false,cIn:''};
var root,el={};
function pack(){return C.packs.filter(function(p){return p.key===S.pack})[0]||C.packs[0]}
function sel(){var p=pack();return{variantId:C.bundles?S.variantId:(p&&p.variantId)||S.variantId,qty:C.qtyBox?S.qty:(p?p.qty:1),upsell:S.upsell,bv:S.bv,bq:S.bq}}
/* ---------- order bump pick (option, pack; display prices, the API prices it) ---------- */
function bshelf(){var k=C.upsell&&C.upsell.pick;if(!k)return 1;if(!k.variants.length)return k.stock;var v=k.variants.filter(function(x){return x.id===(S.bv||k.variantId)})[0];return v?v.stock:0}
function ub(){var u=C.upsell,k=u&&u.pick;if(!k)return{name:u?u.name:'',price:u?u.price:0,compareAt:u?u.compareAt:null,image:u?u.image:null,qty:1};var vid=S.bv||k.variantId,q=S.bq,v=k.variants.filter(function(x){return x.id===vid})[0],pr=k.prices[(vid||'')+'|'+q]||[u.price,u.compareAt||0];return{name:v?k.base+' ('+v.title+')':u.name,price:pr[0],compareAt:pr[1]>pr[0]?pr[1]:null,image:(v&&v.img)||u.image,qty:q}}
function bopts(){var k=C.upsell&&C.upsell.pick;if(!k)return'';var vid=S.bv||k.variantId,h='';
 if(k.variants.length>1)h+='<div class="bump-opts" role="radiogroup" aria-label="অপশন">'+k.variants.map(function(v){var on=v.id===vid;return'<button type="button" role="radio" aria-checked="'+on+'" data-bv="'+esc(v.id)+'"'+(on?' class="on"':'')+'>'+esc(v.title)+'</button>'}).join('')+'</div>';
 if(k.packs.length){var sh=bshelf();h+='<div class="bump-opts bump-packs" role="radiogroup" aria-label="প্যাক">'+[{qty:1,title:k.single}].concat(k.packs).map(function(p){var on=p.qty===S.bq,pr=k.prices[(vid||'')+'|'+p.qty];return'<button type="button" role="radio" aria-checked="'+on+'" data-bq="'+p.qty+'"'+(on?' class="on"':'')+(p.qty>sh?' disabled':'')+'>'+esc(p.title)+(pr?'<small>'+tk(pr[0])+'</small>':'')+'</button>'}).join('')+'</div>'}
 return h?'<div class="bump-pick">'+h+'</div>':''}
function val(k){return el[k]?el[k].value:''}
var RULES={name:function(v){return v.trim().length>=2},phone:okPhone,address:function(v){return v.trim().length>=8}};
var MSG={otp:'মোবাইলে পাঠানো ৬ ডিজিটের কোডটি লিখুন (কোড পাঠান চাপুন)',name:'অনুগ্রহ করে আপনার নাম লিখুন',phone:'সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন',address:'অনুগ্রহ করে সম্পূর্ণ ঠিকানা লিখুন',district:'লিস্ট থেকে আপনার জেলা বেছে নিন',trx:'পেমেন্টের পর পাওয়া ট্রানজেকশন আইডি (TrxID) লিখুন'};
var qt;function quote(){clearTimeout(qt);qt=setTimeout(function(){var c=S.coupon;ask({t:'ehc:quote',sel:sel(),district:S.district||null,phone:okPhone(val('phone'))?phone(val('phone')):null,coupon:c},function(r){S.quote=r.quote||null;S.qerr=r.error||null;S.qcode=c;drawAll()})},200)}
var gt;function guess(){if(S.distByHand)return;clearTimeout(gt);gt=setTimeout(function(){ask({t:'ehc:guess',address:val('address')},function(r){if(S.distByHand||!r.district||r.district===S.district)return;var d=dist(r.district);if(!d)return;S.district=d.key;el.district.value=d.bn;quote()})},350)}
var dt;function draft(){clearTimeout(dt);dt=setTimeout(function(){P.postMessage({t:'ehc:draft',sel:sel(),values:{name:val('name'),phone:val('phone'),address:val('address'),district:S.district}},'*')},600)}
function dist(k){return C.districts.filter(function(d){return d.key===k})[0]}
/* ---------- prices (the API's once quoted) ---------- */
function prices(){var q=S.quote,p=pack();
 var packPrice=q&&q.lines[0]?(q.lines[0].lineSubtotal-q.lines[0].lineDiscount):(p?p.price*(C.qtyBox?S.qty:1):0);
 var up=S.upsell&&C.upsell?ub().price:0;
 var subtotal=q?q.subtotal-q.bundleDiscount:packPrice+up;
 var zone=S.district&&q?q.zone:null;
 return{packPrice:packPrice,subtotal:subtotal,other:q?q.discount-q.bundleDiscount:0,zone:zone,ship:zone?q.shipping:null,total:q?q.total:subtotal,adv:q?q.advanceRequired:null}}
/* ---------- pieces ---------- */
// the chosen option's own picture (bundles on a product with options), else null
function vImg(){if(!C.bundles||!S.variantId)return null;var v=C.variants.filter(function(x){return x.id===S.variantId})[0];return(v&&v.img)||null}
function drawPacks(){var h='',vi=vImg();
 if(C.packs.length){h+='<p class="lbl">প্যাকেজ বেছে নিন</p><div class="packs">';C.packs.forEach(function(p){var on=p.key===S.pack,img=(p.vImg&&vi)||p.img;
  h+='<button type="button" class="pack'+(on?' on':'')+'" data-k="'+esc(p.key)+'" aria-pressed="'+on+'"'+(p.soldOut?' disabled':'')+'>'+(p.badge?'<span class="ptag">'+(/^[\p{L}\p{N}]/u.test(p.badge)?BOLT:'')+esc(p.badge)+'</span>':'')
  +'<span class="dot"></span>'+(img?'<img src="'+esc(img)+'" alt="">':'')+'<span class="t"><span class="nm">'+esc(p.title)+'</span>'+(p.soldOut?'<span class="sub">স্টক শেষ</span>':p.sub?'<span class="sub num">'+esc(p.sub)+'</span>':'')+'</span>'
  +'<span class="p num">'+(p.compareAt&&p.compareAt>p.price?'<s>'+tk(p.compareAt)+'</s>':'')+'<b>'+tk(p.price)+'</b></span></button>'});h+='</div>'}
 if(C.bundles&&C.variants.length){var cur=C.variants.filter(function(v){return v.id===S.variantId})[0]||C.variants[0];var many=C.options.length>1;if(!many)h+='<p class="lbl">অপশন</p>';
  // each option as the product page shows it: buttons, colours or pictures (variant-options.ts)
  C.options.forEach(function(vals,i){if(many)h+='<p class="lbl">'+esc(C.optionNames[i]||'অপশন')+'</p>';h+='<div class="vopts">';vals.forEach(function(x){var want=cur.opts.slice();want[i]=x.value;
   var exact=C.variants.filter(function(v){return v.opts.every(function(y,k){return y===want[k]})})[0];
   var t=exact&&exact.stock>0?exact:C.variants.filter(function(v){return v.opts[i]===x.value&&v.stock>0})[0],on=cur.opts[i]===x.value,look=x.color?'sw':x.image?'im':'';
   h+='<button type="button"'+(t?' data-v="'+esc(t.id)+'"':'')+' class="'+[on?'on':'',look].filter(Boolean).join(' ')+'" aria-pressed="'+on+'"'+(look?' aria-label="'+esc(x.value)+'" title="'+esc(x.value)+'"':'')+(t?'':' disabled')+'>'
    +(look==='sw'?'<span class="s" style="background:'+esc(x.color)+'"></span>':look==='im'?'<img src="'+esc(x.image)+'" alt="">':esc(x.value))+'</button>'});h+='</div>'})}
 if(C.qtyBox){h+='<p class="lbl">পরিমাণ</p><div class="qty"><button type="button" data-d="-1" aria-label="কমান"'+(S.qty<=1?' disabled':'')+'>−</button><b class="num">'+S.qty+'</b><button type="button" data-d="1" aria-label="বাড়ান"'+(S.qty>=C.maxQty?' disabled':'')+'>+</button></div>'}
 el.packs.innerHTML=h}
function drawChip(){var x=prices(),c=el.chip,h='';
 if(!S.district)h='চার্জ অটো বসবে';else if(x.zone&&x.ship!==null)h=CHECK+(x.zone==='inside_dhaka'?'ঢাকার ভিতরে':'ঢাকার বাইরে')+' · <b class="num">'+(x.ship?tk(x.ship):'ফ্রি')+'</b>';
 c.innerHTML=h;c.classList.toggle('wait',!S.district);el.district.classList.toggle('chip-on',!!h);el.hint.classList.toggle('hidden',!!x.zone)}
function method(){var x=prices(),ms=S.wallets.map(function(w){return w.m});if(ms.indexOf(S.pay)>=0)return S.pay;return x.adv&&ms.length?ms[0]:'cod'}
function drawPays(){var x=prices(),m=method(),h='';
 if(!x.adv)h+='<label class="pay full'+(m==='cod'?' on':'')+'"><input type="radio" name="pay" value="cod"'+(m==='cod'?' checked':'')+'><span class="dot"></span><span class="pn"><b>ক্যাশ অন ডেলিভারি</b><small>পণ্য হাতে পেয়ে টাকা দিন</small></span></label>';
 S.wallets.forEach(function(w){h+='<label class="pay'+(m===w.m?' on':'')+'"><input type="radio" name="pay" value="'+w.m+'"'+(m===w.m?' checked':'')+'><span class="dot"></span>'+brand(w)+'</label>'});
 el.pays.innerHTML=h;el.adv.classList.toggle('hidden',!x.adv);
 var w=S.wallets.filter(function(w){return w.m===m})[0];
 if(!w){el.wal.innerHTML='';el.wal.className='wal hidden';el.trx=null;return}
 if(el.wal.dataset.m!==m){el.wal.dataset.m=m;el.wal.className='wal'+(w.cls==='ng'?' ng':'');
  el.wal.innerHTML='<div class="wal-h"><span class="pm-logo '+w.cls+'">'+logo(w)+'</span><span><b>'+esc(w.bn)+'ে পেমেন্ট করুন</b><small>'+esc(w.action)+' করুন, তারপর ট্রানজেকশন আইডি দিন</small></span></div>'
  +'<div class="wal-r"><span>পরিমাণ</span><b class="num" data-amt></b><button type="button" class="cp" data-copy="amt">'+COPY+'<span>কপি</span></button></div>'
  +'<div class="wal-r"><span>'+esc(w.bn)+' নম্বর ('+esc(w.kind)+')</span><b class="num">'+esc(w.number)+'</b><button type="button" class="cp" data-copy="num">'+COPY+'<span>কপি</span></button></div>'
  +'<label class="wal-tx"><span>ট্রানজেকশন আইডি (TrxID)</span><input name="trx" autocomplete="off" autocapitalize="characters" maxlength="20" placeholder="যেমন: 9BX7K2M4QA"></label>';
  el.trx=el.wal.querySelector('input');el.trx.value=S.trx}
 var a=el.wal.querySelector('[data-amt]');a.classList.toggle('pend',!x.zone);a.textContent=x.zone?tk(x.total):'আগে জেলা বেছে নিন';
 if(el.trx)el.trx.classList.toggle('bad',S.bad==='trx')}
var TAG=ic('<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>');
function cApplied(){return S.quote&&S.quote.coupon&&S.qcode===S.coupon?S.quote.coupon:null}
function drawCoupon(){if(!el.cpn)return;var a=cApplied(),checking=!!S.coupon&&S.qcode!==S.coupon,err=!a&&!checking&&S.coupon&&S.quote&&S.quote.couponError?S.quote.couponError:null;
 var sig=a?'a'+a.code:!S.cOpen?'t':'o'+(checking?1:0)+(err||'');if(el.cpn.dataset.sig===sig){var b=el.cpn.querySelector('[data-c-apply]');if(b)b.disabled=checking||!S.cIn.trim();return}el.cpn.dataset.sig=sig;
 if(a){el.cpn.innerHTML='<div class="qcp qcp-on" aria-live="polite"><span class="qcp-ic">'+TAG+'</span><p><b>'+esc(a.code)+'</b><small>'+esc(a.label)+'</small></p><button type="button" class="qcp-x" data-c-x aria-label="কুপন বাদ দিন">'+XS+'</button></div>';return}
 if(!S.cOpen){el.cpn.innerHTML='<button type="button" class="qcp-toggle" data-c-open><span class="qcp-ic">'+TAG+'</span>কুপন কোড আছে?</button>';return}
 el.cpn.innerHTML='<div class="qcp"><div class="qcp-row'+(err?' bad':'')+'"><span class="qcp-ic">'+TAG+'</span><input name="coupon" aria-label="কুপন কোড" placeholder="কুপন কোড লিখুন" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="30" value="'+esc(S.cIn)+'"><button type="button" class="qcp-x" data-c-x aria-label="বন্ধ করুন">'+XS+'</button><button type="button" class="qcp-apply" data-c-apply'+(checking||!S.cIn.trim()?' disabled':'')+'>'+(checking?'…':'Apply')+'</button></div>'+(err?'<p class="qcp-err" role="alert">'+esc(err)+'</p>':'')+'</div>'}
function cApply(){var c=S.cIn.trim().toUpperCase();if(!c)return;S.coupon=c;drawCoupon();quote()}
// a bundle's name with its pieces ("Buy 3 (3 পিস)"), alone when it already names a count ("2 Pcs …");
// the pieces are hidden for now (PCS=0, as SHOW_BUNDLE_PIECES in cart-store.ts): just the name
function pcsName(t,n){t=(t||'').trim();if(!t)return n+' পিস';if(!PCS)return t;return /(^|[^0-9])[0-9]+\s*(pcs?|pieces?|পিস|টি|টা)/i.test(en(t))?t:t+' ('+n+' পিস)'}
function drawSum(){var x=prices(),p=pack(),h='';
 var sub=[C.bundles?(p&&pcsName(p.title,p.qty)):C.packs.length>1?(p&&p.title):null,C.bundles&&S.variantId?(C.variants.filter(function(v){return v.id===S.variantId})[0]||{}).title:null].filter(Boolean).join(' · ')||(sel().qty+' পিস');
 var line=function(img,q,name,s,price,rm){return'<div class="it"><span class="th">'+(img?'<img src="'+esc(img)+'" alt="">':'')+'<span class="q">'+q+'</span></span><span class="nm">'+esc(name)+'<small>'+esc(s)+'</small></span><span class="pr num">'+tk(price)+'</span><button type="button" class="rm'+(rm?'" data-rm aria-label="অফারটা সরান"':' ghost" tabindex="-1" aria-hidden="true"')+'>'+XS+'</button></div>'};
 h=line(vImg()||(p&&p.img),sel().qty,C.productName,sub,x.packPrice,false)+(S.upsell&&C.upsell?(function(b){return line(b.image,b.qty,b.name,'স্পেশাল অফার',b.price,true)})(ub()):'');
 el.items.innerHTML=h;
 h='<div class="row"><span>Subtotal</span><span class="num">'+tk(x.subtotal)+'</span></div>';
 if(x.other>0)h+='<div class="row"><span>'+(S.quote&&S.quote.coupon?'Coupon ('+esc(S.quote.coupon.code)+')':'Discount')+'</span><span class="num">−'+tk(x.other)+'</span></div>';
 h+='<div class="row"><span>Delivery charge</span>'+(x.ship===null?'<span class="pend">Select district</span>':'<span class="num">'+(x.ship?tk(x.ship):'Free')+'</span>')+'</div>';
 h+='<div class="row tot"><span>Total'+(x.ship===null?'<small>Excluding delivery charge</small>':'')+'</span><span class="num">'+tk(x.total)+'</span></div>';
 el.rows.innerHTML=h;drawCoupon();
 if(C.upsell){var u=ub();el.bump.classList.toggle('on',S.upsell);
  el.bump.innerHTML='<svg class="ants" aria-hidden="true"><rect x="1" y="1" rx="13" ry="13"/></svg><div class="bump-body">'+(u.image?'<div class="bump-img"><img src="'+esc(u.image)+'" alt="'+esc(u.name)+'"></div>':'')
  +'<div><b>'+esc(u.name)+'</b><div class="bp num">'+(u.compareAt?'<s>'+tk(u.compareAt)+'</s>':'')+'<strong>'+tk(u.price)+'</strong></div><small>'+esc(C.upsell.note||'একই পার্সেলে যাবে — আলাদা ডেলিভারি চার্জ নেই')+'</small></div></div>'+bopts()
  +'<div class="bump-act">'+(S.upsell?'<div class="bump-done fade"><span>'+CHECK+'অ্যাড হয়ে গেছে</span><button type="button" class="bump-rm" data-rm aria-label="নিব না, রিমুভ করুন">'+X+'রিমুভ</button></div>':'<button type="button" class="bump-yes" data-add><span class="box"></span>হ্যাঁ, আমি এটাও নিতে চাই</button>')+'</div>'}
 var err=S.err||S.qerr;el.err.classList.toggle('hidden',!err);el.err.textContent=err||'';
 el.go.lastChild.textContent=S.placing?'অর্ডার হচ্ছে…':C.cta+' · '+tk(x.total);el.go.disabled=S.placing}
function drawBad(){['name','phone','address','district','otp'].forEach(function(k){el[k].classList.toggle('bad',S.bad===k)})}
/* ---------- OTP (Fraud & security: every order, or big orders) ---------- */
function needOtp(){return!!(S.quote&&S.quote.otpRequired)}
function drawOtp(){var box=el.otpBox;box.classList.toggle('hidden',!needOtp());var ph=phone(val('phone')),changed=S.otpSent&&S.otpSent!==ph;
 el.otpBtn.disabled=S.otpSending||!okPhone(val('phone'))||(S.otpWait>0&&!changed);
 el.otpBtn.textContent=S.otpSending?'পাঠানো হচ্ছে…':S.otpWait>0&&!changed?'আবার পাঠান '+S.otpWait+'s':S.otpSent&&!changed?'আবার পাঠান':'কোড পাঠান';
 el.otpNote.classList.toggle('hidden',!S.otpMsg);el.otpNote.classList.toggle('bad',!!(S.otpMsg&&!S.otpMsg.ok));el.otpNote.textContent=S.otpMsg?S.otpMsg.text:''}
var otpTimer;function sendOtp(){var ph=phone(val('phone'));if(!okPhone(val('phone'))){S.bad='phone';S.err=MSG.phone;drawAll();return}
 S.otpSending=true;S.otpMsg=null;drawOtp();
 ask({t:'ehc:otp',phone:ph},function(r){S.otpSending=false;if(r.error){S.otpMsg={ok:false,text:r.error};drawOtp();return}
  S.otpSent=ph;S.otpWait=r.retryAfter||60;S.otpMsg={ok:true,text:ph+' নম্বরে ৬ ডিজিটের কোড পাঠানো হয়েছে'};drawOtp();el.otp.focus();
  clearInterval(otpTimer);otpTimer=setInterval(function(){S.otpWait-=1;if(S.otpWait<=0){S.otpWait=0;clearInterval(otpTimer)}drawOtp()},1000)})}
function drawAll(){drawChip();drawPays();drawSum();drawBad();drawOtp()}
/* ---------- district picker (Bangla or English typing) ---------- */
function norm(v){return v.normalize('NFC').toLowerCase().replace(/[^a-zঀ-৿]/g,'')}
var shown=[],act=-1;
function openList(on){el.list.hidden=!on;el.district.setAttribute('aria-expanded',on);el.cb.classList.toggle('open',on)}
function paint(){var q=norm(el.district.value),cur=dist(S.district);
 shown=q&&!(cur&&cur.bn===el.district.value)?C.districts.filter(function(d){return norm(d.bn).indexOf(q)>=0||norm(d.name).indexOf(q)>=0}):C.districts;act=shown.length?0:-1;
 el.list.innerHTML=shown.length?shown.map(function(d,i){return'<li role="option" data-i="'+i+'" class="'+(i===act?'act':'')+'"><span>'+esc(d.bn)+'</span><small>'+esc(d.name)+'</small></li>'}).join(''):'<li class="none">কিছু পাওয়া যায়নি — বানান চেক করুন</li>';openList(true)}
function mark(){var li=el.list.querySelectorAll('li[data-i]');for(var i=0;i<li.length;i++){li[i].classList.toggle('act',i===act);if(i===act)li[i].scrollIntoView({block:'nearest'})}}
function choose(d,hand){el.district.value=d.bn;openList(false);if(hand)S.distByHand=true;if(S.district!==d.key){S.district=d.key;quote();draft()}if(S.bad==='district'){S.bad=null;S.err=null}drawAll()}
/* ---------- address suggestions ("Mirpur, Dhaka", as the shop's checkout) ---------- */
var areas=[],aAct=0,aSeq=0;
function aOpen(on){el.alist.hidden=!on;el.address.setAttribute('aria-expanded',on);el.acb.classList.toggle('open',on)}
function aPaint(){if(!areas.length)return aOpen(false);
 el.alist.innerHTML=areas.map(function(a,i){return'<li role="option" data-a="'+i+'" class="'+(i===aAct?'act':'')+'"><span>'+(a.area?'<b>'+esc(a.area)+'</b>, '+esc(a.name):'<b>'+esc(a.name)+'</b>')+'</span><small>'+esc(a.bn)+'</small></li>'}).join('');aOpen(true)}
function aMark(){var li=el.alist.querySelectorAll('li[data-a]');for(var i=0;i<li.length;i++){li[i].classList.toggle('act',i===aAct);if(i===aAct)li[i].scrollIntoView({block:'nearest'})}}
function aAsk(){var n=++aSeq;ask({t:'ehc:areas',address:val('address')},function(r){if(n!==aSeq)return;areas=r.list||[];aAct=0;aPaint()})}
function aPick(a){if(!a)return;el.address.value=a.address;areas=[];aOpen(false);var d=dist(a.key);if(d)choose(d,true);if(S.bad==='address'){S.bad=null;S.err=null;drawAll()}draft()}
/* ---------- mount ---------- */
function mount(){root=document.getElementById('${EMBED_MOUNT_ID}');if(!root)return;
 var st=document.createElement('style');st.textContent=window.__EHC_CSS;document.head.appendChild(st);
 var brand=getComputedStyle(document.documentElement).getPropertyValue('--brand').trim();
 var hasOrder=!!document.getElementById('order');
 root.innerHTML='<div class="ehc"'+(brand?' style="--ehc-brand:'+esc(brand)+'"':'')+'><section class="order"'+(hasOrder?'':' id="order"')+'><div class="wrap">'
 +(C.heading?'<div class="sec-h"><span class="co-pill">'+ic('<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6"/>',2.2)+'চেকআউট</span><h2>অর্ডার করতে ফর্মটি পূরণ করুন</h2><p>কোনো অগ্রিম টাকা লাগবে না — পণ্য হাতে পেয়ে পরিশোধ করুন</p></div>':'')
 +'<form class="o-grid" autocomplete="on" novalidate><div class="card"><div data-packs></div><p class="lbl">আপনার তথ্য দিন</p><div class="fields">'
 +'<span class="inp">'+ic('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>')+'<input name="name" autocomplete="shipping name" maxlength="120" aria-label="আপনার নাম" placeholder="আপনার পূর্ণ নাম"></span>'
 +'<span class="inp">'+ic('<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>')+'<input name="phone" type="tel" inputmode="numeric" autocomplete="shipping tel" maxlength="14" aria-label="মোবাইল নম্বর" placeholder="মোবাইল নম্বর (01XXXXXXXXX)"></span>'
 +'<div class="cb ab"><span class="inp">'+ic('<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9v12h14V9"/><path d="M10 21v-6h4v6"/>')+'<input name="address" role="combobox" aria-expanded="false" aria-controls="ehc-addr" aria-autocomplete="list" autocomplete="shipping street-address" maxlength="300" aria-label="সম্পূর্ণ ঠিকানা" placeholder="সম্পূর্ণ ঠিকানা (বাসা, রোড, এলাকা, থানা)"></span><ul class="cb-list" id="ehc-addr" role="listbox" hidden></ul></div>'
 +'<div class="cb dc"><span class="inp">'+ic('<path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>')+'<input name="district" role="combobox" aria-label="জেলা" aria-expanded="false" aria-controls="ehc-dist" aria-autocomplete="list" autocomplete="shipping address-level2" placeholder="জেলা"><span class="dchip" aria-live="polite"></span>'
 +'<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></span><ul class="cb-list" id="ehc-dist" role="listbox" hidden></ul></div>'
 +'<p class="c-hint"><span>ঢাকার ভিতরে <b class="num">'+tk(C.charges.inside)+'</b> · ঢাকার বাইরে <b class="num">'+tk(C.charges.outside)+'</b> — জেলা দিলে চার্জ অটো বসবে</span></p>'
 +'<button type="button" class="add-note" data-note-add>+ নোট যোগ করুন</button>'
 +'<span class="inp has-x hidden" data-note>'+ic('<path d="M4 4h16v12H8l-4 4z"/><path d="M8 9h8M8 12h5"/>')+'<input name="note" maxlength="500" aria-label="অর্ডার নোট" placeholder="অর্ডার নোট (ঐচ্ছিক)"><button type="button" class="inp-x" data-note-x aria-label="নোট বাদ দিন">'+X+'</button></span></div>'
 +'<div class="otp hidden" data-otp><p>অর্ডার করতে আপনার মোবাইল নম্বরটি SMS কোড দিয়ে যাচাই করুন</p><div class="otp-row"><span class="inp">'+ic('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>')+'<input name="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" aria-label="SMS কোড" placeholder="SMS-এ পাওয়া কোড"></span><button type="button" class="otp-btn" data-otp-send>কোড পাঠান</button></div><p class="otp-note hidden" aria-live="polite"></p></div>'
 +'<div class="sep"></div><p class="lbl">পেমেন্ট মেথড</p><div class="pays"></div><p class="c-hint hidden" data-adv><span>এই নম্বরে অর্ডারের জন্য আগে পেমেন্ট করতে হবে।</span></p><div class="wal hidden"></div></div>'
 +'<div class="card sum"><p class="lbl">আপনার অর্ডার</p><div class="items"></div><div class="cpn"></div><div class="rows"></div>'+(C.upsell?'<div class="bump"></div>':'')
 +'<div class="err hidden" role="alert"></div><button type="submit" class="btn btn-red submit satin">'+BOLT+'<span></span></button><p class="note">অর্ডারের পর আমাদের প্রতিনিধি কল করে কনফার্ম করবেন</p></div></form></div></section></div>';
 var f=root.querySelector('form');
 el={packs:root.querySelector('[data-packs]'),chip:root.querySelector('.dchip'),hint:root.querySelector('.fields .c-hint'),cb:root.querySelector('.cb.dc'),list:root.querySelector('#ehc-dist'),acb:root.querySelector('.cb.ab'),alist:root.querySelector('#ehc-addr'),pays:root.querySelector('.pays'),adv:root.querySelector('[data-adv]'),wal:root.querySelector('.wal'),items:root.querySelector('.items'),rows:root.querySelector('.rows'),bump:root.querySelector('.bump'),cpn:root.querySelector('.cpn'),err:root.querySelector('.err'),go:root.querySelector('.submit'),otpBox:root.querySelector('[data-otp]'),otpBtn:root.querySelector('[data-otp-send]'),otpNote:root.querySelector('.otp-note')};
 ['name','phone','address','district','otp'].forEach(function(k){el[k]=f.elements[k]});
 el.otp.addEventListener('input',function(){el.otp.value=el.otp.value.replace(/\D/g,'').slice(0,6);if(S.bad==='otp'){S.bad=null;S.err=null;drawAll()}});
 el.otpBtn.addEventListener('click',sendOtp);
 el.cpn.addEventListener('click',function(e){var t=e.target;
  if(t.closest('[data-c-open]')){S.cOpen=true;drawCoupon();var i=el.cpn.querySelector('input');if(i)i.focus();return}
  if(t.closest('[data-c-x]')){var had=!!S.coupon;S.coupon=null;S.cIn='';S.cOpen=false;drawCoupon();if(had)quote();return}
  if(t.closest('[data-c-apply]'))cApply()});
 el.cpn.addEventListener('keydown',function(e){if(e.key==='Enter'&&e.target.name==='coupon'){e.preventDefault();cApply()}});
 f.addEventListener('click',function(e){var add=e.target.closest('[data-note-add]'),x=e.target.closest('[data-note-x]');if(!add&&!x)return;
  var box=root.querySelector('[data-note]'),btn=root.querySelector('[data-note-add]');
  if(add){box.classList.remove('hidden');btn.classList.add('hidden');f.elements.note.focus()}else{f.elements.note.value='';box.classList.add('hidden');btn.classList.remove('hidden')}});
 drawPacks();drawAll();quote();
 ask({t:'ehc:pay'},function(r){S.wallets=r.wallets||[];drawAll()});
 el.packs.addEventListener('click',function(e){var b=e.target.closest('button');if(!b||b.disabled)return;
  if(b.dataset.k)S.pack=b.dataset.k;else if(b.dataset.v)S.variantId=b.dataset.v;else if(b.dataset.d)S.qty=Math.max(1,Math.min(C.maxQty,S.qty+(+b.dataset.d)));
  drawPacks();drawSum();quote();draft()});
 f.addEventListener('input',function(e){var k=e.target.name;
  if(k==='coupon'){S.cIn=e.target.value;drawCoupon();return}
  if(k==='phone')e.target.value=en(e.target.value).replace(/[^0-9+]/g,'');
  if(k==='trx'){e.target.value=e.target.value.replace(/[^a-z0-9]/gi,'').toUpperCase();S.trx=e.target.value}
  if(k==='district'){S.district='';S.distByHand=true;paint();drawAll();quote()}
  if(S.bad===k){S.bad=null;S.err=null;drawAll()}
  if(k==='address'){guess();aAsk()}if(k==='phone'){drawOtp();if(okPhone(e.target.value))quote()}if(k!=='trx'&&k!=='otp')draft()});
 f.addEventListener('change',function(e){if(e.target.name==='pay'){S.pay=e.target.value;drawPays()}});
 el.district.addEventListener('focus',function(){el.district.select();paint()});
 el.address.addEventListener('focus',aAsk);
 el.address.addEventListener('blur',function(){aSeq++;setTimeout(function(){aOpen(false)},120)});
 el.address.addEventListener('keydown',function(e){if(el.alist.hidden||!areas.length)return;
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();aAct=(aAct+(e.key==='ArrowDown'?1:areas.length-1))%areas.length;aMark()}
  else if(e.key==='Enter'){e.preventDefault();aPick(areas[aAct])}
  else if(e.key==='Escape')aOpen(false)});
 el.alist.addEventListener('mousedown',function(e){var li=e.target.closest('li[data-a]');if(li){e.preventDefault();aPick(areas[+li.dataset.a])}});
 el.district.addEventListener('keydown',function(e){
  if(e.key==='ArrowDown'){e.preventDefault();if(el.list.hidden)paint();act=Math.min(act+1,shown.length-1);mark()}
  else if(e.key==='ArrowUp'){e.preventDefault();act=Math.max(act-1,0);mark()}
  else if(e.key==='Enter'){if(!el.list.hidden&&shown[act]){e.preventDefault();choose(shown[act],true)}}
  else if(e.key==='Escape')openList(false)});
 el.list.addEventListener('mousedown',function(e){var li=e.target.closest('li[data-i]');if(li){e.preventDefault();choose(shown[+li.dataset.i],true)}});
 el.district.addEventListener('blur',function(){setTimeout(function(){openList(false)},120);var q=norm(el.district.value);var hit=q&&C.districts.filter(function(d){return norm(d.bn)===q||norm(d.name)===q})[0];if(hit)choose(hit,true)});
 root.addEventListener('click',function(e){var t=e.target;
  var bv=t.closest('[data-bv]'),bq=t.closest('[data-bq]');
  if(bv||bq){if(C.upsell&&C.upsell.pick){if(bv){S.bv=bv.dataset.bv;if(S.bq>bshelf())S.bq=1}else if(!bq.disabled)S.bq=+bq.dataset.bq;drawSum();if(S.upsell)quote();draft()}return}
  if(t.closest('[data-add]')){S.upsell=true;drawSum();quote();draft()}
  else if(t.closest('[data-rm]')){S.upsell=false;drawSum();quote();draft()}
  var cp=t.closest('.cp');if(cp){var x=prices(),txt=cp.dataset.copy==='amt'?(x.zone?String(Math.round(x.total)):''):cp.previousElementSibling.textContent;if(!txt)return;
   var done=function(){cp.classList.add('done');cp.lastChild.textContent='কপি ✓';setTimeout(function(){cp.classList.remove('done');cp.lastChild.textContent='কপি'},1500)};
   if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(txt).then(done,function(){});}});
 f.addEventListener('focusin',function(){P.postMessage({t:'ehc:focus',sel:sel()},'*')},{once:true});
 f.addEventListener('submit',function(e){e.preventDefault();if(S.placing)return;
  var fail=function(k){S.bad=k;S.err=MSG[k];drawAll();var i=k==='trx'?el.trx:el[k];if(i){i.scrollIntoView({behavior:'smooth',block:'center'});i.focus({preventScroll:true})}};
  if(!RULES.name(val('name')))return fail('name');if(!RULES.phone(val('phone')))return fail('phone');if(!RULES.address(val('address')))return fail('address');if(!S.district)return fail('district');
  if(needOtp()&&!/^\d{6}$/.test(val('otp')))return fail('otp');
  var m=method();if(m!=='cod'&&!/^[A-Z0-9]{8,12}$/.test(S.trx))return fail('trx');
  S.placing=true;S.err=null;S.bad=null;drawAll();
  ask({t:'ehc:order',sel:sel(),form:{name:val('name').trim(),phone:phone(val('phone')),address:val('address').trim(),district:S.district,pay:m,trx:m==='cod'?null:S.trx,otp:needOtp()?val('otp'):null,note:(f.elements.note.value||'').trim(),coupon:cApplied()?cApplied().code:null}},function(r){if(r.ok)return;S.placing=false;S.err=r.error||'অর্ডার করা যায়নি। আবার চেষ্টা করুন বা আমাদের কল করুন।';drawAll()})});
}
// for the page's own buttons: EhansCheckout.selectPack(2), .selectVariant('Blue'), .scrollTo()
window.EhansCheckout={
 selectPack:function(q){q=+q;var p=C.packs.filter(function(x){return x.qty===q&&!x.soldOut})[0];if(C.bundles){if(!p)return false;S.pack=p.key}else if(C.qtyBox){if(!(q>=1&&q<=C.maxQty))return false;S.qty=q}else{p=C.packs[q-1];if(!p||p.soldOut)return false;S.pack=p.key}if(el.packs){drawPacks();drawSum();quote()}return true},
 selectVariant:function(v){var pick=C.bundles?C.variants.filter(function(x){return(x.id===v||x.title===v)&&x.stock>0})[0]:C.packs.filter(function(x){return(x.variantId===v||x.title===v)&&!x.soldOut})[0];if(!pick)return false;if(C.bundles)S.variantId=pick.id;else S.pack=pick.key;if(el.packs){drawPacks();drawSum();quote()}return true},
 scrollTo:function(){if(root)root.scrollIntoView({behavior:'smooth',block:'start'})}
};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
})();`;

/** JSON that can sit inside a <script> (no "</script>" breakout). */
const scriptJson = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u' + '003c');

/**
 * The frame's document: the admin's HTML with the order form's script in its <head> and the
 * first [checkout] replaced by the mount point.
 */
export function buildLandingDocument(html: string, config: EmbedConfig): string {
  const inject =
    `<script>window.__EHC=${scriptJson(config)};window.__EHC_CSS=${scriptJson(STYLE)};</script>` +
    `<script>${SCRIPT}</script>`;
  const body = html.replace(LANDING_CHECKOUT_SHORTCODE, `<div id="${EMBED_MOUNT_ID}"></div>`);
  const head = /<head(\s[^>]*)?>/i.exec(body);
  if (head)
    return (
      body.slice(0, head.index + head[0].length) + inject + body.slice(head.index + head[0].length)
    );
  const root = /<html(\s[^>]*)?>/i.exec(body);
  if (root) {
    const at = root.index + root[0].length;
    return `${body.slice(0, at)}<head>${inject}</head>${body.slice(at)}`;
  }
  return `<!doctype html><html><head><meta charset="utf-8">${inject}</head><body>${body}</body></html>`;
}
