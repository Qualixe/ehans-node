import { describe, expect, it } from 'vitest';
import { emailLogo, renderEmail } from './email-layout.js';

describe('emailLogo', () => {
  const o = 'https://s.example.com';

  it('uses the email copy made at upload first', () => {
    expect(
      emailLogo({ logo: '/uploads/branding/a.svg', emailLogo: '/uploads/branding/b.png' }, o),
    ).toBe(`${o}/uploads/branding/b.png`);
  });

  it('keeps PNG / JPG logos as they are', () => {
    expect(emailLogo({ logo: '/uploads/branding/a.png?v=2', emailLogo: '' }, o)).toBe(
      `${o}/uploads/branding/a.png`,
    );
  });

  it('falls back to the bundled PNG logo for SVG, WebP or no logo', () => {
    const png = `${o}/assets/live/brand/ehans-mart-logo.png`;
    expect(emailLogo({ logo: '/uploads/branding/a.svg', emailLogo: '' }, o)).toBe(png);
    expect(emailLogo({ logo: '/assets/live/brand/ehans-mart-logo.webp' }, o)).toBe(png);
    expect(emailLogo(undefined, o)).toBe(png);
  });

  it('gives no picture without the shop address', () => {
    expect(emailLogo({ logo: '/uploads/branding/a.png' }, '')).toBeNull();
  });
});

describe('renderEmail', () => {
  const base = {
    storeName: 'Ehans Mart',
    logoUrl: 'https://shop.example.com/logo.png',
    origin: 'https://shop.example.com',
    preheader: 'Hi',
    heading: 'Welcome',
    paragraphs: ['Hello'],
  };

  it('escapes everything it is given', () => {
    const html = renderEmail({
      ...base,
      heading: '<script>alert(1)</script>',
      paragraphs: ['a "quote" & <b>tag</b>'],
      quote: '<img src=x onerror=alert(1)>',
      details: [['Name', '<i>x</i>']],
    });
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('<i>x</i>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('a &quot;quote&quot; &amp; &lt;b&gt;tag&lt;/b&gt;');
  });

  it('has the logo, the button and its link as text', () => {
    const html = renderEmail({
      ...base,
      button: { label: 'Set your password', url: 'https://shop.example.com/admin/invite/abc' },
    });
    expect(html).toContain('src="https://shop.example.com/logo.png"');
    expect(html).toContain('>Set your password</a>');
    expect(html.match(/https:\/\/shop\.example\.com\/admin\/invite\/abc/g)).toHaveLength(3);
  });

  it('falls back to the store name without a logo', () => {
    expect(renderEmail({ ...base, logoUrl: null })).toContain('>Ehans Mart</span>');
  });

  it("loads the storefront's fonts from the shop", () => {
    const html = renderEmail(base);
    expect(html).toContain("src:url('https://shop.example.com/assets/fonts/Figtree-Bold.ttf')");
    expect(html).toContain("font-family:'Hind Siliguri'");
    expect(renderEmail({ ...base, origin: '' })).not.toContain('@font-face');
  });
});
