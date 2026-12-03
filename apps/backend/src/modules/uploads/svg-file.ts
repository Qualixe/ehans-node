/**
 * SVG uploads (the store logo). An SVG is an XML document that can carry scripts, so it is only
 * accepted when it is plain artwork: no scripts, event handlers, embedded HTML, external
 * references or DTDs. The file is stored as uploaded (never rewritten); on top of this check,
 * .svg files are served with a sandboxing Content-Security-Policy (SVG_RESPONSE_HEADERS).
 */

export interface DetectedSvg {
  ext: 'svg';
  mime: 'image/svg+xml';
  width: number | null;
  height: number | null;
}

export type SvgCheck = { ok: true; image: DetectedSvg } | { ok: false; reason: string };

/** Sent with every .svg response (API static files and the storefront proxy). */
export const SVG_RESPONSE_HEADERS = {
  'Content-Security-Policy':
    "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox",
  'X-Content-Type-Options': 'nosniff',
} as const;

const NOT_ALLOWED = 'The SVG contains scripts or other active content and cannot be used.';

/** Element names (with or without a namespace prefix, e.g. `<svg:script>`) that are refused. */
const FORBIDDEN_ELEMENTS =
  /<\s*(?:[\w.-]+:)?(?:script|foreignobject|iframe|frame|embed|object|applet|meta|link|base|handler|listener|set|animate|animatemotion|animatetransform|discard)[\s/>]/i;

const FORBIDDEN_TEXT: RegExp[] = [
  /<!doctype/i, // DTDs / entities (billion laughs, external entities)
  /<!entity/i,
  /<\?xml-stylesheet/i,
  /\son[a-z]+\s*=/i, // onload=, onclick=, …
  /javascript\s*:/i,
  /vbscript\s*:/i,
  /@import/i,
  /expression\s*\(/i,
];

/** href / xlink:href / src may only point inside the file or at an embedded raster image. */
const REFERENCE = /\s(?:[\w.-]+:)?(?:href|src)\s*=\s*(["'])([\s\S]*?)\1/gi;
const CSS_URL = /url\(\s*(["']?)([^)]*?)\1\s*\)/gi;
const SAFE_TARGET = /^(?:#[\w.:-]*|data:image\/(?:png|jpe?g|webp|gif);base64,[a-z0-9+/=\s]*)$/i;

function sizeOf(value: string | undefined): number | null {
  if (!value) return null;
  const match = /^\s*(\d+(?:\.\d+)?)\s*(?:px)?\s*$/i.exec(value);
  return match ? Math.round(Number(match[1])) || null : null;
}

function attribute(tag: string, name: string): string | undefined {
  return new RegExp(`\\s${name}\\s*=\\s*(["'])([\\s\\S]*?)\\1`, 'i').exec(tag)?.[2];
}

/**
 * null = not an SVG at all (let the caller give its usual "wrong type" message);
 * otherwise whether it is safe to keep, with the size from width/height or the viewBox.
 */
export function checkSvg(buf: Buffer): SvgCheck | null {
  if (buf.includes(0)) return null; // binary
  const text = buf.toString('utf8').replace(/^﻿/, '');
  // optional XML declaration and comments, then the <svg> root; nothing after </svg>
  const root = /^\s*(?:<\?xml[^>]*\?>\s*)?(?:<!--[\s\S]*?-->\s*)*(<svg(?:\s[^>]*)?>)/i.exec(
    text,
  )?.[1];
  if (!root) return null;
  if (!/<\/svg\s*>\s*(?:<!--[\s\S]*?-->\s*)*$/i.test(text)) {
    return { ok: false, reason: 'The SVG file is incomplete or not valid.' };
  }

  if (FORBIDDEN_ELEMENTS.test(text) || FORBIDDEN_TEXT.some((rule) => rule.test(text))) {
    return { ok: false, reason: NOT_ALLOWED };
  }
  for (const [, , target] of text.matchAll(REFERENCE)) {
    if (!SAFE_TARGET.test(target!.trim())) {
      return {
        ok: false,
        reason:
          'The SVG links to outside files. Embed everything in the file (or export it again).',
      };
    }
  }
  for (const [, , target] of text.matchAll(CSS_URL)) {
    if (!SAFE_TARGET.test(target!.trim())) return { ok: false, reason: NOT_ALLOWED };
  }

  let width = sizeOf(attribute(root, 'width'));
  let height = sizeOf(attribute(root, 'height'));
  const viewBox = attribute(root, 'viewBox')
    ?.trim()
    .split(/[\s,]+/)
    .map(Number);
  if ((!width || !height) && viewBox?.length === 4 && viewBox.every(Number.isFinite)) {
    width = Math.round(viewBox[2]!) || null;
    height = Math.round(viewBox[3]!) || null;
  }
  return { ok: true, image: { ext: 'svg', mime: 'image/svg+xml', width, height } };
}
