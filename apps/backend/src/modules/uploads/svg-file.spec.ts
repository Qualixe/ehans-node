import { describe, expect, it } from 'vitest';
import { checkSvg } from './svg-file.js';

const svg = (body: string, attrs = 'xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 70"') =>
  Buffer.from(`<svg ${attrs}>${body}</svg>`);

describe('checkSvg', () => {
  it('accepts plain artwork and reads the size from the viewBox', () => {
    const result = checkSvg(
      Buffer.from(
        `﻿<?xml version="1.0" encoding="UTF-8"?>\n<!-- Generator: Illustrator -->\n` +
          `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 300 70">` +
          `<defs><linearGradient id="g"><stop offset="0" stop-color="#f55"/></linearGradient>` +
          `<style>.a{fill:url(#g)}</style></defs>` +
          `<path class="a" d="M0 0h10v10z"/><use xlink:href="#g"/>` +
          `<image href="data:image/png;base64,iVBORw0KGgo="/></svg>\n`,
      ),
    );
    expect(result).toEqual({
      ok: true,
      image: { ext: 'svg', mime: 'image/svg+xml', width: 300, height: 70 },
    });
  });

  it('prefers width/height and accepts <svg> without attributes', () => {
    expect(checkSvg(svg('<rect/>', 'width="120px" height="40"'))).toMatchObject({
      ok: true,
      image: { width: 120, height: 40 },
    });
    expect(checkSvg(Buffer.from('<svg><rect/></svg>'))).toMatchObject({
      ok: true,
      image: { width: null, height: null },
    });
  });

  it('returns null for files that are not SVG', () => {
    expect(checkSvg(Buffer.from('<html><svg></svg></html>'))).toBeNull();
    expect(checkSvg(Buffer.from('hello'))).toBeNull();
    expect(checkSvg(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0]))).toBeNull();
  });

  it.each([
    ['script', '<script>alert(1)</script>'],
    ['namespaced script', '<x:script xmlns:x="http://www.w3.org/2000/svg">alert(1)</x:script>'],
    ['event handler', '<rect onload="alert(1)"/>'],
    ['event handler on root', '', 'xmlns="http://www.w3.org/2000/svg" onload="alert(1)"'],
    ['foreignObject', '<foreignObject><iframe src="x"></iframe></foreignObject>'],
    ['javascript link', '<a href="javascript:alert(1)"><rect/></a>'],
    ['animated href', '<a><set attributeName="href" to="javascript:alert(1)"/></a>'],
    ['external image', '<image href="https://example.com/track.png"/>'],
    ['external use', '<use xlink:href="other.svg#icon"/>'],
    ['html data URL', '<image href="data:text/html;base64,PHNjcmlwdD4="/>'],
    ['css import', '<style>@import url(https://example.com/x.css);</style>'],
    ['css external url', '<style>.a{fill:url(https://example.com/x)}</style>'],
  ])('rejects %s', (_name, body, attrs?: string) => {
    expect(checkSvg(svg(body, attrs))).toMatchObject({ ok: false });
  });

  it('rejects DTDs and entities', () => {
    const doc = '<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY a "aaaa">]><svg>&a;</svg>';
    // the DOCTYPE comes before <svg>, so it isn't even recognised as an accepted SVG
    expect(checkSvg(Buffer.from(doc))?.ok ?? false).toBe(false);
    expect(checkSvg(svg('<!ENTITY a "x">'))).toMatchObject({ ok: false });
  });

  it('rejects content after the closing tag', () => {
    expect(checkSvg(Buffer.from('<svg></svg><script>alert(1)</script>'))).toMatchObject({
      ok: false,
    });
  });
});
