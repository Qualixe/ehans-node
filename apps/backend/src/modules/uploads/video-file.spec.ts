import { describe, expect, it } from 'vitest';
import { detectVideo, PRODUCT_VIDEO_PATH } from './uploads.service.js';

const box = (brand: string) =>
  Buffer.concat([
    Buffer.from([0, 0, 0, 24]),
    Buffer.from(`ftyp${brand}`, 'latin1'),
    Buffer.alloc(8),
  ]);

describe('detectVideo', () => {
  it('accepts MP4 and WebM, refuses QuickTime and other files', () => {
    expect(detectVideo(box('isom'))).toBe('mp4');
    expect(detectVideo(box('mp42'))).toBe('mp4');
    expect(detectVideo(Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f]))).toBe('webm');
    expect(detectVideo(box('qt  '))).toBeNull();
    expect(detectVideo(Buffer.from('<html>'))).toBeNull();
  });

  it('only stored video paths count as product videos', () => {
    expect(
      PRODUCT_VIDEO_PATH.test('/uploads/product-videos/0193c0de-1111-7222-8333-444455556666.mp4'),
    ).toBe(true);
    expect(
      PRODUCT_VIDEO_PATH.test('/uploads/products/0193c0de-1111-7222-8333-444455556666.mp4'),
    ).toBe(false);
    expect(PRODUCT_VIDEO_PATH.test('https://example.com/x.mp4')).toBe(false);
  });
});
