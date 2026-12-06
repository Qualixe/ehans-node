import { describe, expect, it } from 'vitest';
import { blurbOf } from './catalog-checkout.service.js';

describe('blurbOf', () => {
  it('takes the first real sentence as plain text', () => {
    expect(blurbOf('<p>Hi.</p><p>Keeps food fresh for days. Easy to clean.</p>')).toBe(
      'Keeps food fresh for days.',
    );
  });

  it('splits Bangla sentences on the dari and decodes entities', () => {
    expect(blurbOf('রান্নাঘরের জন্য সেরা টুল।&nbsp;সহজে পরিষ্কার করা যায়।')).toBe(
      'রান্নাঘরের জন্য সেরা টুল।',
    );
  });

  it('shortens long text and returns null for none', () => {
    expect(blurbOf('a'.repeat(200))).toHaveLength(120);
    expect(blurbOf('<p> </p>')).toBeNull();
    expect(blurbOf(null)).toBeNull();
  });
});
