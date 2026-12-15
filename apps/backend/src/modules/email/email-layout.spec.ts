import { describe, expect, it } from 'vitest';
import { emailLogo, renderEmail } from './email-layout.js';

describe('emailLogo', () => {
  it('uses the PNG copy of the launch WebP logo, absolute', () => {
    expect(emailLogo('/assets/live/brand/ehans-mart-logo.webp', 'https://shop.example.com')).toBe(
      'https://shop.example.com/assets/live/brand/ehans-mart-logo.png',
    );
  });

  it('keeps PNG / JPG uploads, drops SVG, WebP and missing ones', () => {
    expect(emailLogo('/uploads/branding/a.png?v=2', 'https://s.example.com')).toBe(
      'https://s.example.com/uploads/branding/a.png',
    );
    expect(emailLogo('/uploads/branding/a.svg', 'https://s.example.com')).toBeNull();
    expect(emailLogo('/uploads/branding/a.webp', 'https://s.example.com')).toBeNull();
    expect(emailLogo(undefined, 'https://s.example.com')).toBeNull();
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
});
