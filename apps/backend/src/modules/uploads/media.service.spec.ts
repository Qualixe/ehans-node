import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { MediaService, uploadsInHtml } from './media.service.js';
import type { UploadsService } from './uploads.service.js';

const A = '/uploads/library/0198a1b2-0000-7000-8000-000000000001.jpg';
const B = '/uploads/products/0198a1b2-0000-7000-8000-000000000002.png';

function setup() {
  const rows = [
    { id: 'a', path: A, name: 'a.jpg' },
    { id: 'b', path: B, name: 'b.png' },
  ];
  const prisma = {
    mediaFile: {
      findMany: vi.fn(({ where }: { where: { id: { in: string[] } } }) =>
        Promise.resolve(rows.filter((r) => where.id.in.includes(r.id))),
      ),
    },
  } as unknown as PrismaService;
  const del = vi.fn(() => Promise.resolve());
  const uploads = { delete: del } as unknown as UploadsService;
  const media = new MediaService(prisma, uploads);
  media.registerUsage(
    'catalog',
    () =>
      Promise.resolve([
        { path: B, use: { label: 'Product: Mug', href: '/admin/products/1/edit' } },
      ]),
    () => Promise.resolve(),
  );
  return { media, del };
}

describe('MediaService.remove', () => {
  it('deletes files nothing uses', async () => {
    const { media, del } = setup();
    await expect(media.remove(['a'])).resolves.toEqual({ deleted: 1 });
    expect(del).toHaveBeenCalledWith(A);
  });

  it('refuses the whole request when a file is in use', async () => {
    const { media, del } = setup();
    await expect(media.remove(['a', 'b'])).rejects.toThrow(BadRequestException);
    expect(del).not.toHaveBeenCalled();
  });

  it('deletes nothing when a module cannot say where files are used', async () => {
    const { media, del } = setup();
    media.registerUsage(
      'broken',
      () => Promise.reject(new Error('db down')),
      () => Promise.resolve(),
    );
    await expect(media.remove(['a'])).rejects.toThrow(BadRequestException);
    expect(del).not.toHaveBeenCalled();
  });
});

describe('uploadsInHtml', () => {
  it('finds uploaded files in HTML, once each', () => {
    expect(
      uploadsInHtml(`<p><img src="${A}"><img src="${A}"> <a href="/assets/x.jpg">x</a></p>`),
    ).toEqual([A]);
    expect(uploadsInHtml(null)).toEqual([]);
  });
});

describe('MediaService.replace', () => {
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  );
  const NEW = '/uploads/library/0198a1b2-0000-7000-8000-000000000009.png';

  function replaceSetup(fail = false) {
    const row = {
      id: 'a',
      path: A,
      kind: 'image',
      folder: 'library',
      name: 'a.jpg',
      alt: null,
      bytes: 9,
      width: 1,
      height: 1,
      createdAt: new Date(),
    };
    const update = vi.fn(({ data }: { data: object }) => Promise.resolve({ ...row, ...data }));
    const prisma = {
      mediaFile: { findUnique: vi.fn(() => Promise.resolve(row)), update },
    } as unknown as PrismaService;
    const storeImage = vi.fn(() => Promise.resolve({ path: NEW, width: 1, height: 1 }));
    const del = vi.fn(() => Promise.resolve());
    const uploads = { storeImage, delete: del, fileOf: () => null } as unknown as UploadsService;
    const media = new MediaService(prisma, uploads);
    const swapped: [string, string][] = [];
    media.registerUsage(
      'catalog',
      () => Promise.resolve([]),
      (from, to) => {
        swapped.push([from, to.path]);
        return Promise.resolve();
      },
    );
    media.registerUsage(
      'content',
      () => Promise.resolve([]),
      (from, to) => {
        if (fail) return Promise.reject(new Error('db down'));
        swapped.push([from, to.path]);
        return Promise.resolve();
      },
    );
    return { media, update, del, swapped };
  }

  it('points every use at the new file and keeps the entry', async () => {
    const { media, update, swapped } = replaceSetup();
    const out = await media.replace('a', { buffer: png, size: png.length });
    expect(swapped).toEqual([
      [A, NEW],
      [A, NEW],
    ]);
    expect(out.path).toBe(NEW);
    expect(update).toHaveBeenCalledOnce();
  });

  it('puts everything back when a module fails', async () => {
    const { media, update, del, swapped } = replaceSetup(true);
    await expect(media.replace('a', { buffer: png, size: png.length })).rejects.toThrow(
      BadRequestException,
    );
    expect(swapped).toEqual([
      [A, NEW],
      [NEW, A],
    ]);
    expect(del).toHaveBeenCalledWith(NEW);
    expect(update).not.toHaveBeenCalled();
  });

  it('refuses a file that is not a picture', async () => {
    const { media } = replaceSetup();
    await expect(media.replace('a', { buffer: Buffer.from('nope'), size: 4 })).rejects.toThrow(
      BadRequestException,
    );
  });
});
