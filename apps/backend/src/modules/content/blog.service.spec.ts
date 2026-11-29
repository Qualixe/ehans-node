import { readMinutes, withToc } from './blog.service.js';

describe('blog helpers', () => {
  it('numbers every h2 and lists it for "In this article" (without "1." prefixes)', () => {
    const { html, toc } = withToc(
      '<p>Intro</p><h2>1. Lock the <strong>fridge</strong></h2><p>x</p><h2>Stop doors</h2>',
    );
    expect(html).toBe(
      '<p>Intro</p><h2 id="section-1">1. Lock the <strong>fridge</strong></h2><p>x</p><h2 id="section-2">Stop doors</h2>',
    );
    expect(toc).toEqual([
      { id: 'section-1', text: 'Lock the fridge' },
      { id: 'section-2', text: 'Stop doors' },
    ]);
  });

  it('reads at 200 words a minute, at least 1 minute', () => {
    expect(readMinutes('<p>short</p>')).toBe(1);
    expect(readMinutes(`<p>${'word '.repeat(450)}</p>`)).toBe(3);
  });
});
