import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { LandingPageDto } from './landing.dto.js';

/** What the admin form posts (multipart: every value is text, lists are JSON). */
const form = (over: Record<string, string> = {}) => ({
  title: 'Fridge cover',
  slug: 'fridge-cover',
  productId: '01a22554-aba7-7269-b58f-3f23b5208e66',
  headline: 'Keep your fridge clean',
  subheadline: '',
  bodyHtml: '',
  highlights: '["Waterproof", "Washable"]',
  faqs: '[{"question":"How long is delivery?","answer":"1-3 days."}]',
  ctaText: 'Order now',
  metaDescription: '',
  status: 'live',
  offerPrice: '',
  regularPrice: '',
  offerText: '',
  upsellProductId: '',
  videoUrl: '',
  showCountdown: '1',
  showReviews: '1',
  showWhatsapp: '0',
  ...over,
});

const check = async (body: Record<string, string>) => {
  const dto = plainToInstance(LandingPageDto, body);
  const errors = await validate(dto, { whitelist: true, forbidNonWhitelisted: true });
  return {
    dto,
    messages: errors
      .flatMap((e) => [e, ...(e.children ?? []).flatMap((c) => c.children ?? [c])])
      .flatMap((e) => Object.values(e.constraints ?? {})),
  };
};

describe('LandingPageDto (multipart form)', () => {
  it('parses the JSON lists and flags', async () => {
    const { dto, messages } = await check(form());
    expect(messages).toEqual([]);
    expect(dto.highlights).toEqual(['Waterproof', 'Washable']);
    expect(dto.faqs).toEqual([{ question: 'How long is delivery?', answer: '1-3 days.' }]);
    expect(dto.status).toBe('live');
    expect(dto.showCountdown).toBe(true);
    expect(dto.showWhatsapp).toBe(false);
    expect(dto.offerPrice).toBeNull();
    expect(dto.upsellProductId).toBeNull();
    expect(dto.subheadline).toBeNull();
  });

  it('validates each FAQ', async () => {
    const { messages } = await check(form({ faqs: '[{"question":"","answer":"x"}]' }));
    expect(messages).toContain('Every FAQ needs a question.');
  });

  it('refuses addresses with spaces or capitals', async () => {
    const { messages } = await check(form({ slug: 'Fridge Cover!' }));
    expect(messages.join(' ')).toContain('small letters, numbers and dashes');
  });

  it('reads the offer prices as whole taka', async () => {
    const { dto, messages } = await check(form({ offerPrice: '1,250', regularPrice: '৳1800' }));
    expect(messages).toEqual([]);
    expect(dto.offerPrice).toBe(1250);
    expect(dto.regularPrice).toBe(1800);
  });

  it('refuses an unknown status and a non-https video link', async () => {
    const { messages } = await check(form({ status: 'hidden', videoUrl: 'youtube.com/x' }));
    expect(messages).toContain('Choose Live, Draft or Paused.');
    expect(messages.join(' ')).toContain('https://');
  });

  it('keeps the Custom HTML page as written (blank = the template)', async () => {
    const html =
      '<!doctype html><html><head><script>x()</script></head><body>[checkout]</body></html>';
    expect((await check(form({ customHtml: html }))).dto.customHtml).toBe(html);
    expect((await check(form({ customHtml: '  ' }))).dto.customHtml).toBeNull();
    expect((await check(form())).dto.customHtml).toBeNull();
  });
});
