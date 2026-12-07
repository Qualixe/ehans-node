import { LANDING_CHECKOUT_SHORTCODE } from '@ehans/shared';

/**
 * Landing pages → Custom HTML: the admin's own page runs in a sandboxed frame (no access to the
 * shop's cookies, storage or API), and its [checkout] shortcode becomes this order form. The
 * form asks the page around the frame (landing-html.tsx) for prices and to place the order, by
 * postMessage, so prices, stock and orders stay on the API.
 */

/** What the order form shows (prices are display only; the API prices the order). */
export interface EmbedConfig {
  cta: string;
  /** product with options: its variants (out of stock ones disabled) */
  variants: { id: string; title: string; stock: number }[];
  variantId: string | null;
  /** Bundle & Save: the only quantities offered; empty = a quantity box */
  packs: {
    qty: number;
    title: string;
    sub: string | null;
    badge: string | null;
    price: number;
    compareAt: number | null;
  }[];
  qty: number;
  maxQty: number;
  upsell: { name: string; price: number; image: string | null } | null;
  districts: { key: string; label: string }[];
}

/** The [checkout] mount point. */
export const EMBED_MOUNT_ID = 'ehans-checkout';

const STYLE = `
.ehc{--a:var(--ehc-accent,var(--brand,var(--accent,#ea580c)));--a-soft:color-mix(in srgb,var(--a) 9%,#fff);--line:#e4e1de;--mut:#6b7079;font-family:inherit;color:inherit;max-width:640px;margin:0 auto;text-align:left}
.ehc *{box-sizing:border-box}
.ehc-card{background:#fff;border:1px solid #efebe6;border-radius:18px;padding:18px;box-shadow:0 8px 26px rgba(120,100,80,.07)}
.ehc-lbl{font-size:15px;font-weight:700;margin:4px 0 10px}
.ehc-packs,.ehc-fields{display:grid;gap:10px;margin-bottom:18px}
.ehc-pack{position:relative;display:flex;align-items:center;gap:12px;width:100%;min-height:62px;padding:10px 14px;border:1.5px solid var(--line);border-radius:12px;background:#f8f7f6;font:inherit;color:inherit;text-align:left;cursor:pointer}
.ehc-pack.on{border-color:var(--a);background:var(--a-soft)}
.ehc-dot{width:20px;height:20px;border-radius:50%;border:1.5px solid #8f8f96;background:#fff;flex:none;display:grid;place-items:center}
.ehc-pack.on .ehc-dot{border:2px solid var(--a)}
.ehc-pack.on .ehc-dot::after{content:"";width:10px;height:10px;border-radius:50%;background:var(--a)}
.ehc-pt{flex:1;min-width:0;line-height:1.3}
.ehc-pt b{display:block;font-size:16px;font-weight:600}
.ehc-pt small{font-size:12.5px;color:var(--mut)}
.ehc-pp{text-align:right;flex:none;line-height:1.25}
.ehc-pp s{display:block;font-size:13px;color:#9a9fa7}
.ehc-pp b{font-size:17px}
.ehc-badge{position:absolute;top:-10px;left:44px;background:#221e1b;color:#fff;font-size:11.5px;font-weight:700;border-radius:6px;padding:3px 8px}
.ehc-opts{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:18px}
.ehc-opt{min-height:40px;padding:6px 14px;border:1.5px solid var(--line);border-radius:10px;background:#fff;font:inherit;font-size:14px;cursor:pointer;color:inherit}
.ehc-opt.on{border-color:var(--a);background:var(--a-soft);font-weight:700}
.ehc-opt:disabled{opacity:.45;text-decoration:line-through;cursor:not-allowed}
.ehc-qty{display:inline-flex;align-items:center;border:1.5px solid var(--line);border-radius:12px;overflow:hidden;margin-bottom:18px}
.ehc-qty button{width:44px;height:44px;border:0;background:#f4f3f2;font-size:20px;cursor:pointer;color:inherit}
.ehc-qty span{min-width:48px;text-align:center;font-weight:700}
.ehc-f{display:grid;gap:5px;font-size:14px;font-weight:600}
.ehc-f input,.ehc-f select,.ehc-f textarea{font:inherit;font-size:16px;font-weight:400;border:1px solid #dedee2;border-radius:12px;padding:12px 14px;min-height:50px;width:100%;background:#fff;color:inherit}
.ehc-f input:focus,.ehc-f select:focus{outline:none;border-color:var(--a);box-shadow:0 0 0 3px color-mix(in srgb,var(--a) 15%,transparent)}
.ehc-f .bad{border-color:#e5484d;background:#fff8f8}
.ehc-f em{font-style:normal;font-size:12.5px;font-weight:500;color:#c62828}
.ehc-up{display:flex;align-items:center;gap:12px;padding:12px;border:2px dashed color-mix(in srgb,var(--a) 50%,#fff);border-radius:12px;margin-bottom:18px;cursor:pointer;font-size:14.5px}
.ehc-up.on{border-style:solid;border-color:#16a34a;background:#f2faf5}
.ehc-up input{width:20px;height:20px;accent-color:var(--a);flex:none}
.ehc-up img{width:52px;height:52px;border-radius:8px;object-fit:cover;flex:none}
.ehc-sum{border-top:1px dashed #dcdce0;padding-top:12px;display:grid;gap:8px;font-size:15px}
.ehc-row{display:flex;justify-content:space-between;gap:12px}
.ehc-row span:first-child{color:var(--mut)}
.ehc-row.tot{font-weight:700;font-size:18px;border-top:1px dashed #dcdce0;padding-top:10px}
.ehc-row.tot span:first-child{color:inherit}
.ehc-row.tot span:last-child{color:var(--a)}
.ehc-err{margin-top:12px;color:#b42318;background:#fff1f1;border-radius:10px;padding:10px 12px;font-size:14px}
.ehc-go{width:100%;margin-top:14px;min-height:56px;border:0;border-radius:14px;background:var(--a);color:#fff;font:inherit;font-size:18px;font-weight:700;cursor:pointer}
.ehc-go:disabled{opacity:.7;cursor:wait}
.ehc-note{margin:10px 0 0;text-align:center;color:#8d929b;font-size:13px}
`;

/** The order form (plain JS in the frame; talks to the parent page by postMessage). */
const SCRIPT = String.raw`(function(){
var C=window.__EHC,P=window.parent,seq=0,wait={};
function ask(m,cb){m.id=++seq;wait[m.id]=cb;P.postMessage(m,'*')}
window.addEventListener('message',function(e){if(e.source!==P)return;var d=e.data;if(d&&d.t==='ehc:reply'&&wait[d.id]){var cb=wait[d.id];delete wait[d.id];cb(d)}});
// links leave the frame for the real tab (the frame is a sandbox)
document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[href]');if(!a)return;var h=a.getAttribute('href')||'';if(h.charAt(0)==='#'||/^javascript:/i.test(h))return;if(!a.target)a.target='_top'},true);
var tk=function(n){return'৳'+Math.round(n).toLocaleString('en-US')};
var esc=function(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})};
var S={variantId:C.variantId,qty:C.qty,upsell:false,district:'',distByHand:false,quote:null,qerr:null,placing:false,err:null,bad:{}};
var root,els={};
function sel(){return{variantId:S.variantId,qty:S.qty,upsell:S.upsell}}
function val(k){return els[k]?els[k].value:''}
function phone(v){return v.replace(/[০-৯]/g,function(d){return d.charCodeAt(0)-0x09E6}).replace(/[\s-]/g,'').replace(/^\+?88(?=01)/,'')}
var RULES={name:function(v){return v.trim().length>=2},phone:function(v){return/^01[3-9]\d{8}$/.test(phone(v))},address:function(v){return v.trim().length>=8},district:function(v){return v!==''}};
var MSG={name:'আপনার নাম লিখুন',phone:'সঠিক ১১ ডিজিটের মোবাইল নাম্বার দিন (01XXXXXXXXX)',address:'পুরো ঠিকানা লিখুন (বাসা, রোড, এলাকা, থানা)',district:'আপনার জেলা নির্বাচন করুন'};
var qt;function quote(){clearTimeout(qt);qt=setTimeout(function(){ask({t:'ehc:quote',sel:sel(),district:S.district||null},function(r){S.quote=r.quote||null;S.qerr=r.error||null;drawSum()})},200)}
var gt;function guess(){if(S.distByHand)return;clearTimeout(gt);gt=setTimeout(function(){ask({t:'ehc:guess',address:val('address')},function(r){if(S.distByHand||!r.district||r.district===S.district)return;S.district=r.district;els.district.value=r.district;quote()})},400)}
var dt;function draft(){clearTimeout(dt);dt=setTimeout(function(){P.postMessage({t:'ehc:draft',sel:sel(),values:{name:val('name'),phone:val('phone'),address:val('address'),district:S.district}},'*')},600)}
function choices(){var h='';
 if(C.variants.length){h+='<p class="ehc-lbl">অপশন নির্বাচন করুন</p><div class="ehc-opts">';C.variants.forEach(function(v){h+='<button type="button" class="ehc-opt'+(v.id===S.variantId?' on':'')+'" data-v="'+esc(v.id)+'"'+(v.stock>0?'':' disabled')+'>'+esc(v.title)+'</button>'});h+='</div>'}
 if(C.packs.length){h+='<p class="ehc-lbl">প্যাকেজ বেছে নিন</p><div class="ehc-packs">';C.packs.forEach(function(p){h+='<button type="button" class="ehc-pack'+(p.qty===S.qty?' on':'')+'" data-q="'+p.qty+'" aria-pressed="'+(p.qty===S.qty)+'">'+(p.badge?'<span class="ehc-badge">'+esc(p.badge)+'</span>':'')+'<span class="ehc-dot"></span><span class="ehc-pt"><b>'+esc(p.title)+'</b>'+(p.sub?'<small>'+esc(p.sub)+'</small>':'')+'</span><span class="ehc-pp">'+(p.compareAt?'<s>'+tk(p.compareAt)+'</s>':'')+'<b>'+tk(p.price)+'</b></span></button>'});h+='</div>'}
 else{h+='<p class="ehc-lbl">পরিমাণ</p><div class="ehc-qty"><button type="button" data-d="-1" aria-label="-">−</button><span>'+S.qty+'</span><button type="button" data-d="1" aria-label="+">+</button></div>'}
 return h}
function drawChoices(){els.choices.innerHTML=choices()}
function field(k,label,html){return'<label class="ehc-f">'+label+html+'<em data-e="'+k+'"></em></label>'}
function drawSum(){var q=S.quote,h='';
 if(S.qerr)h='<div class="ehc-err">'+esc(S.qerr)+'</div>';
 else if(!q)h='<div class="ehc-row"><span>হিসাব করা হচ্ছে…</span><span></span></div>';
 else{q.lines.forEach(function(l){h+='<div class="ehc-row"><span>'+esc(l.name+(l.variantTitle?' · '+l.variantTitle:''))+' × '+l.quantity+'</span><span>'+tk(l.lineSubtotal)+'</span></div>'});
  if(q.discount>0)h+='<div class="ehc-row"><span>ছাড়</span><span>−'+tk(q.discount)+'</span></div>';
  h+='<div class="ehc-row"><span>ডেলিভারি চার্জ</span><span>'+(S.district&&q.zone?(q.shipping>0?tk(q.shipping):'ফ্রি'):'জেলা দিন')+'</span></div>';
  h+='<div class="ehc-row tot"><span>সর্বমোট</span><span>'+tk(q.total)+'</span></div>'}
 els.sum.innerHTML=h;
 els.go.textContent=S.placing?'অর্ডার হচ্ছে…':C.cta+(q&&!S.qerr?' · '+tk(q.total):'');
 els.go.disabled=S.placing;
 els.err.hidden=!S.err;els.err.textContent=S.err||''}
function showBad(){['name','phone','address','district'].forEach(function(k){var e=root.querySelector('[data-e="'+k+'"]');e.textContent=S.bad[k]?MSG[k]:'';els[k].classList.toggle('bad',!!S.bad[k])})}
function mount(){root=document.getElementById('${EMBED_MOUNT_ID}');if(!root)return;
 var st=document.createElement('style');st.textContent=window.__EHC_CSS;document.head.appendChild(st);
 var opts='<option value="">জেলা বেছে নিন</option>'+C.districts.map(function(d){return'<option value="'+esc(d.key)+'">'+esc(d.label)+'</option>'}).join('');
 root.innerHTML='<form class="ehc" novalidate><div class="ehc-card"><div data-c></div><p class="ehc-lbl">আপনার তথ্য দিন</p><div class="ehc-fields">'
 +field('name','আপনার নাম','<input name="name" autocomplete="name" maxlength="120">')
 +field('phone','মোবাইল নাম্বার','<input name="phone" type="tel" inputmode="numeric" autocomplete="tel" maxlength="14" placeholder="01XXXXXXXXX">')
 +field('address','সম্পূর্ণ ঠিকানা','<input name="address" autocomplete="street-address" maxlength="300" placeholder="বাসা, রোড, এলাকা, থানা">')
 +field('district','জেলা','<select name="district">'+opts+'</select>')
 +'</div>'+(C.upsell?'<label class="ehc-up">'+'<input type="checkbox" name="upsell">'+(C.upsell.image?'<img src="'+esc(C.upsell.image)+'" alt="">':'')+'<span>হ্যাঁ, <b>'+esc(C.upsell.name)+'</b> ও নিতে চাই — '+tk(C.upsell.price)+'</span></label>':'')
 +'<div class="ehc-sum"></div><div class="ehc-err" hidden></div><button type="submit" class="ehc-go"></button><p class="ehc-note">পণ্য হাতে পেয়ে টাকা দিন — ক্যাশ অন ডেলিভারি</p></div></form>';
 var f=root.querySelector('form');els.choices=root.querySelector('[data-c]');els.sum=root.querySelector('.ehc-sum');els.err=root.querySelector('.ehc-err');els.go=root.querySelector('.ehc-go');
 ['name','phone','address','district'].forEach(function(k){els[k]=f.elements[k]});
 drawChoices();drawSum();quote();
 els.choices.addEventListener('click',function(e){var b=e.target.closest('button');if(!b)return;
  if(b.dataset.v){S.variantId=b.dataset.v}else if(b.dataset.q){S.qty=+b.dataset.q}else if(b.dataset.d){S.qty=Math.max(1,Math.min(C.maxQty,S.qty+(+b.dataset.d)))}
  drawChoices();quote();draft()});
 f.addEventListener('input',function(e){var k=e.target.name;if(k==='phone'){e.target.value=e.target.value.replace(/[০-৯]/g,function(d){return d.charCodeAt(0)-0x09E6}).replace(/[^0-9+]/g,'')}
  if(S.bad[k]&&RULES[k]&&RULES[k](e.target.value)){S.bad[k]=false;showBad()}
  if(k==='address')guess();draft()});
 f.addEventListener('change',function(e){var k=e.target.name;if(k==='district'){S.district=e.target.value;S.distByHand=true;if(S.bad.district&&S.district){S.bad.district=false;showBad()}quote();draft()}
  if(k==='upsell'){S.upsell=e.target.checked;e.target.closest('.ehc-up').classList.toggle('on',S.upsell);quote();draft()}});
 f.addEventListener('focusin',function(){P.postMessage({t:'ehc:focus',sel:sel()},'*')},{once:true});
 f.addEventListener('submit',function(e){e.preventDefault();if(S.placing)return;
  S.bad={};['name','phone','address','district'].forEach(function(k){if(!RULES[k](k==='district'?S.district:val(k)))S.bad[k]=true});showBad();
  var first=['name','phone','address','district'].filter(function(k){return S.bad[k]})[0];
  if(first){els[first].scrollIntoView({behavior:'smooth',block:'center'});els[first].focus({preventScroll:true});return}
  if(C.variants.length&&!S.variantId){S.err='একটি অপশন নির্বাচন করুন';drawSum();return}
  S.placing=true;S.err=null;drawSum();
  ask({t:'ehc:order',sel:sel(),form:{name:val('name').trim(),phone:phone(val('phone')),address:val('address').trim(),district:S.district}},function(r){if(r.ok)return;S.placing=false;S.err=r.error||'Something went wrong. Please try again or call us.';drawSum()})});
}
// for the page's own buttons: EhansCheckout.selectPack(2), .selectVariant('Blue'), .scrollTo()
window.EhansCheckout={
 selectPack:function(q){q=+q;if(C.packs.length?!C.packs.some(function(p){return p.qty===q}):!(q>=1&&q<=C.maxQty))return false;S.qty=q;if(els.choices){drawChoices();quote()}return true},
 selectVariant:function(v){var m=C.variants.filter(function(x){return(x.id===v||x.title===v)&&x.stock>0})[0];if(!m)return false;S.variantId=m.id;if(els.choices){drawChoices();quote()}return true},
 scrollTo:function(){if(root)root.scrollIntoView({behavior:'smooth',block:'start'})}
};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
})();`;

/** JSON that can sit inside a <script> (no "</script>" breakout). */
const scriptJson = (v: unknown) => JSON.stringify(v).replace(/</g, String.raw`\u003c`);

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
