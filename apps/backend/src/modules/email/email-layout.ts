/**
 * The store's HTML email: logo on top, a white card on the storefront's cream background, the
 * storefront red (#ff5554) for the button. Tables and inline styles only (what Gmail / Outlook
 * understand); every value is escaped. A plain-text version is always sent next to it.
 */

const BRAND = '#ff5554';
const BRAND_DARK = '#e5484d';
const INK = '#211913';
const MUTED = '#6c6c6c';
const PAGE = '#fcf7f5';
const LINE = '#efe6e2';
const FONT = "Figtree, 'DM Sans', 'Segoe UI', Helvetica, Arial, sans-serif";

export const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/** The logo email apps can show: PNG / JPG / GIF by absolute URL (not SVG or WebP); else none. */
export function emailLogo(logo: string | null | undefined, origin: string): string | null {
  const path = (logo ?? '').split('?')[0] ?? '';
  // the launch logo is WebP: a PNG copy sits next to it
  const png = path.replace(/\/ehans-mart-logo\.webp$/, '/ehans-mart-logo.png');
  if (!/\.(png|jpe?g|gif)$/i.test(png)) return null;
  if (/^https:\/\//.test(png)) return png;
  return png.startsWith('/') && origin ? `${origin}${png}` : null;
}

export interface EmailContent {
  storeName: string;
  /** absolute image URL (emailLogo) or null = the store name as text */
  logoUrl: string | null;
  /** the shop's address, for the logo link and the footer */
  origin: string;
  /** hidden preview line shown by inbox lists */
  preheader: string;
  heading: string;
  /** paragraphs (plain text, escaped here) */
  paragraphs: string[];
  /** label / value rows under the paragraphs (e.g. a contact message's details) */
  details?: [string, string][];
  /** a quoted block (e.g. the visitor's message) */
  quote?: string;
  button?: { label: string; url: string };
  /** small grey lines under the button */
  notes?: string[];
}

export function renderEmail(c: EmailContent): string {
  const e = escapeHtml;
  const host = c.origin.replace(/^https?:\/\//, '');
  const logo = c.logoUrl
    ? `<img src="${e(c.logoUrl)}" width="190" alt="${e(c.storeName)}" style="display:block;width:190px;max-width:70%;height:auto;border:0;margin:0 auto">`
    : `<span style="font:700 24px ${FONT};color:${BRAND}">${e(c.storeName)}</span>`;
  const paragraphs = c.paragraphs
    .map(
      (p) =>
        `<p style="margin:0 0 14px;font:400 15px/1.6 ${FONT};color:${INK}">${e(p).replace(/\n/g, '<br>')}</p>`,
    )
    .join('');
  const details = c.details?.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 18px;border:1px solid ${LINE};border-radius:12px;border-collapse:separate">${c.details
        .map(
          ([k, v], i) =>
            `<tr><td style="padding:10px 14px;font:600 13px ${FONT};color:${MUTED};width:110px;vertical-align:top;${i ? `border-top:1px solid ${LINE};` : ''}">${e(k)}</td><td style="padding:10px 14px;font:500 14px/1.5 ${FONT};color:${INK};${i ? `border-top:1px solid ${LINE};` : ''}">${e(v)}</td></tr>`,
        )
        .join('')}</table>`
    : '';
  const quote = c.quote
    ? `<div style="margin:0 0 18px;padding:14px 16px;background:${PAGE};border-left:4px solid ${BRAND};border-radius:8px;font:400 15px/1.6 ${FONT};color:${INK}">${e(c.quote).replace(/\n/g, '<br>')}</div>`
    : '';
  const button = c.button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px auto 22px"><tr><td style="border-radius:999px;background:${BRAND}" bgcolor="${BRAND}"><a href="${e(c.button.url)}" target="_blank" style="display:inline-block;padding:14px 34px;border-radius:999px;border:1px solid ${BRAND_DARK};font:700 15px ${FONT};color:#ffffff;text-decoration:none">${e(c.button.label)}</a></td></tr></table>`
    : '';
  const notes = (c.notes ?? [])
    .map(
      (n) =>
        `<p style="margin:0 0 8px;font:400 13px/1.55 ${FONT};color:${MUTED}">${e(n).replace(/\n/g, '<br>')}</p>`,
    )
    .join('');
  const fallback = c.button
    ? `<p style="margin:0 0 8px;font:400 12px/1.5 ${FONT};color:${MUTED}">Button not working? Copy this link into your browser:<br><a href="${e(c.button.url)}" style="color:${BRAND};word-break:break-all">${e(c.button.url)}</a></p>`
    : '';
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${e(c.heading)}</title></head>
<body style="margin:0;padding:0;background:${PAGE}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${e(c.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${PAGE}" style="background:${PAGE}"><tr><td align="center" style="padding:32px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td align="center" style="padding:0 0 22px"><a href="${e(c.origin || '#')}" target="_blank" style="text-decoration:none">${logo}</a></td></tr>
<tr><td style="background:#ffffff;border-radius:18px;border-top:5px solid ${BRAND};box-shadow:0 8px 24px rgba(33,25,19,.06);padding:34px 32px 26px" bgcolor="#ffffff">
<h1 style="margin:0 0 18px;font:700 23px/1.3 ${FONT};color:${INK}">${e(c.heading)}</h1>
${paragraphs}${details}${quote}${button}${notes}${fallback}
</td></tr>
<tr><td align="center" style="padding:20px 10px 0;font:400 12px/1.6 ${FONT};color:${MUTED}">${e(c.storeName)}${host ? ` · <a href="${e(c.origin)}" style="color:${MUTED};text-decoration:underline">${e(host)}</a>` : ''}</td></tr>
</table></td></tr></table>
</body></html>`;
}
