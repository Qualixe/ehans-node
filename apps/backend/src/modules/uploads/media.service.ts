import { open, readFile, readdir, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import {
  MEDIA_MAX_IMAGE_BYTES,
  type MediaFileRow,
  type MediaKind,
  type MediaKindFilter,
  type MediaPage,
  type MediaSizeFilter,
  type MediaSort,
  type MediaUsageFilter,
  type MediaUse,
} from '@ehans/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { detectImage } from './image-file.js';
import {
  LIBRARY_FOLDERS,
  type UploadedImage,
  UPLOADS_URL_PREFIX,
  UploadsService,
  detectVideo,
} from './uploads.service.js';

/** Where a module uses uploaded files: one entry per (path, place). */
export type MediaUsageSource = () => Promise<{ path: string; use: MediaUse }[]>;
/** The new file that takes an old one's place ("Replace" in Files). */
export interface MediaReplacement {
  path: string;
  width: number | null;
  height: number | null;
}
/** Points every use of `from` at the new file (in the module's own tables / settings). */
export type MediaReplaceFn = (from: string, to: MediaReplacement) => Promise<void>;

/** Swaps one uploaded path for another inside HTML. */
export const replaceInHtml = (html: string, from: string, to: string): string =>
  html.split(from).join(to);

const PAGE_SIZE = 40;
/** /uploads/<folder>/<uuid>.<ext> inside HTML (descriptions, blog posts, pages). */
const UPLOAD_IN_HTML = /\/uploads\/[a-z-]+\/[0-9a-f-]{36}\.[a-z0-9]+/g;

/** Every uploaded file path mentioned in a piece of HTML. */
export const uploadsInHtml = (html: string | null | undefined): string[] =>
  html ? [...new Set(html.match(UPLOAD_IN_HTML) ?? [])] : [];

/**
 * Content → Files (Shopify-style media library): lists every uploaded image and video, uploads
 * new ones, renames, and deletes files nothing uses. Modules that keep upload paths tell it
 * where each file is used (registerUsage), so it never reads their tables itself.
 */
@Injectable()
export class MediaService implements OnModuleInit {
  private readonly logger = new Logger(MediaService.name);
  private readonly sources: { name: string; find: MediaUsageSource; replace: MediaReplaceFn }[] =
    [];
  /** did every module answer the last "where used" question */
  private complete = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly uploads: UploadsService,
  ) {}

  onModuleInit(): void {
    // files uploaded before Files existed (or copied in by hand) are added in the background
    void this.sync().catch((error: unknown) =>
      this.logger.warn('media sync failed', { error: String(error) }),
    );
  }

  registerUsage(name: string, find: MediaUsageSource, replace: MediaReplaceFn): void {
    this.sources.push({ name, find, replace });
  }

  /** Adds files found in the upload folders and drops entries whose file is gone. */
  async sync(): Promise<{ added: number; removed: number }> {
    const known = new Set(
      (await this.prisma.mediaFile.findMany({ select: { path: true } })).map((r) => r.path),
    );
    const onDisk = new Set<string>();
    const rows: Prisma.MediaFileCreateManyInput[] = [];
    for (const folder of LIBRARY_FOLDERS) {
      const dir = path.join(this.uploads.root, folder);
      const names = await readdir(dir).catch(() => [] as string[]);
      for (const name of names) {
        const publicPath = `${UPLOADS_URL_PREFIX}${folder}/${name}`;
        onDisk.add(publicPath);
        if (known.has(publicPath)) continue;
        const entry = await this.describe(path.join(dir, name)).catch(() => null);
        if (!entry) continue;
        rows.push({ path: publicPath, folder, name, ...entry });
      }
    }
    if (rows.length) await this.prisma.mediaFile.createMany({ data: rows, skipDuplicates: true });
    const gone = [...known].filter((p) => !onDisk.has(p));
    if (gone.length) await this.prisma.mediaFile.deleteMany({ where: { path: { in: gone } } });
    if (rows.length || gone.length) {
      this.logger.log('media synced', { added: rows.length, removed: gone.length });
    }
    return { added: rows.length, removed: gone.length };
  }

  /** Kind, size and picture size of a file on disk (null: not an image or video we keep). */
  private async describe(file: string) {
    const info = await stat(file);
    if (!info.isFile()) return null;
    const head = Buffer.alloc(64);
    const handle = await open(file, 'r');
    try {
      await handle.read(head, 0, 64, 0);
    } finally {
      await handle.close();
    }
    const base = { bytes: info.size, createdAt: info.mtime };
    if (detectVideo(head)) return { ...base, kind: 'video', width: null, height: null };
    if (info.size > 20 * 1024 * 1024) return null;
    const image = detectImage(await readFile(file));
    if (image) return { ...base, kind: 'image', width: image.width, height: image.height };
    // an SVG logo (Settings → Branding)
    if (file.endsWith('.svg')) return { ...base, kind: 'image', width: null, height: null };
    return null;
  }

  /** path → where it is used, asked from every module each time (never out of date). */
  async uses(): Promise<Map<string, MediaUse[]>> {
    const map = new Map<string, MediaUse[]>();
    const results = await Promise.allSettled(this.sources.map((s) => s.find()));
    let complete = true;
    results.forEach((result, i) => {
      if (result.status === 'rejected') {
        complete = false;
        this.logger.warn('media usage source failed', {
          source: this.sources[i]!.name,
          error: String(result.reason),
        });
        return;
      }
      for (const { path: p, use } of result.value) {
        const list = map.get(p) ?? [];
        if (!list.some((u) => u.label === use.label)) list.push(use);
        map.set(p, list);
      }
    });
    this.complete = complete;
    return map;
  }

  async list(query: {
    q?: string;
    kind?: MediaKindFilter;
    usage?: MediaUsageFilter;
    size?: MediaSizeFilter;
    sort?: MediaSort;
    page?: number;
  }): Promise<MediaPage> {
    const uses = await this.uses();
    const used = [...uses.keys()];
    const where: Prisma.MediaFileWhereInput = {};
    if (query.kind && query.kind !== 'all') where.kind = query.kind;
    const q = query.q?.trim();
    if (q) {
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { alt: { contains: q, mode: 'insensitive' } },
      ];
    }
    const MB = 1024 * 1024;
    if (query.size === 'small') where.bytes = { lt: MB };
    if (query.size === 'medium') where.bytes = { gte: MB, lte: 10 * MB };
    if (query.size === 'large') where.bytes = { gt: 10 * MB };
    if (query.usage === 'used') where.path = { in: used };
    if (query.usage === 'unused') where.path = { notIn: used };
    const orders: Record<MediaSort, Prisma.MediaFileOrderByWithRelationInput> = {
      newest: { createdAt: 'desc' },
      oldest: { createdAt: 'asc' },
      name: { name: 'asc' },
      name_desc: { name: 'desc' },
      largest: { bytes: 'desc' },
      smallest: { bytes: 'asc' },
    };
    const orderBy = [orders[query.sort ?? 'newest']];
    orderBy.push({ id: 'desc' });

    const total = await this.prisma.mediaFile.count({ where });
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const page = Math.min(Math.max(1, query.page ?? 1), totalPages);
    const [rows, byKind, size, unused] = await Promise.all([
      this.prisma.mediaFile.findMany({
        where,
        orderBy,
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      this.prisma.mediaFile.groupBy({ by: ['kind'], _count: { _all: true } }),
      this.prisma.mediaFile.aggregate({ _sum: { bytes: true } }),
      this.prisma.mediaFile.count({ where: { path: { notIn: used } } }),
    ]);
    const count = (kind: MediaKind) => byKind.find((k) => k.kind === kind)?._count._all ?? 0;
    return {
      items: rows.map((r) => this.row(r, uses)),
      page,
      pageSize: PAGE_SIZE,
      total,
      totalPages,
      stats: {
        files: count('image') + count('video'),
        images: count('image'),
        videos: count('video'),
        bytes: size._sum.bytes ?? 0,
        unused,
      },
    };
  }

  private row(r: Prisma.MediaFileGetPayload<object>, uses: Map<string, MediaUse[]>): MediaFileRow {
    return {
      id: r.id,
      path: r.path,
      kind: r.kind === 'video' ? 'video' : 'image',
      name: r.name,
      alt: r.alt,
      bytes: r.bytes,
      width: r.width,
      height: r.height,
      createdAt: r.createdAt.toISOString(),
      uses: uses.get(r.path) ?? [],
    };
  }

  /** Uploads straight to Files: images (4 MB) to /uploads/library, videos (40 MB) as product videos. */
  async upload(files: UploadedImage[]): Promise<{ items: MediaFileRow[]; errors: string[] }> {
    if (!files.length) throw new BadRequestException(['Choose at least one file.']);
    const paths: string[] = [];
    const errors: string[] = [];
    for (const file of files) {
      const label = file.originalname ?? 'A file';
      if (!detectVideo(file.buffer) && !detectImage(file.buffer)) {
        errors.push(`${label}: use JPG, PNG, WebP, MP4 or WebM.`);
        continue;
      }
      try {
        paths.push(
          detectVideo(file.buffer)
            ? await this.uploads.storeVideo(file)
            : (await this.uploads.storeImage(file, 'library', MEDIA_MAX_IMAGE_BYTES)).path,
        );
      } catch (error) {
        const message =
          error instanceof BadRequestException ? String(error.message) : 'could not be saved.';
        errors.push(`${label}: ${message}`);
      }
    }
    if (!paths.length) throw new BadRequestException(errors);
    const rows = await this.prisma.mediaFile.findMany({ where: { path: { in: paths } } });
    const uses = await this.uses();
    return { items: rows.map((r) => this.row(r, uses)), errors };
  }

  async update(id: string, change: { name?: string; alt?: string | null }): Promise<MediaFileRow> {
    const row = await this.prisma.mediaFile.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('That file no longer exists.');
    const name = change.name?.trim();
    if (change.name !== undefined && !name) {
      throw new BadRequestException(['The file needs a name.']);
    }
    const updated = await this.prisma.mediaFile.update({
      where: { id },
      data: {
        ...(name ? { name } : {}),
        ...(change.alt !== undefined ? { alt: change.alt?.trim() || null } : {}),
      },
    });
    return this.row(updated, await this.uses());
  }

  /** Deletes files nothing uses; refuses the whole request when any of them is still in use. */
  async remove(ids: string[]): Promise<{ deleted: number }> {
    const rows = await this.prisma.mediaFile.findMany({ where: { id: { in: ids } } });
    if (!rows.length) throw new NotFoundException('Those files no longer exist.');
    const uses = await this.uses();
    // a module that couldn't answer: nothing is deleted (its files may be in use)
    if (!this.complete) {
      throw new BadRequestException(['Could not check where the files are used. Try again.']);
    }
    const busy = rows.filter((r) => uses.get(r.path)?.length);
    if (busy.length) {
      throw new BadRequestException(
        busy
          .slice(0, 5)
          .map(
            (r) => `“${r.name}” is used in ${uses.get(r.path)![0]!.label}: remove it there first.`,
          ),
      );
    }
    for (const r of rows) await this.uploads.delete(r.path);
    this.logger.log('media deleted', { count: rows.length });
    return { deleted: rows.length };
  }

  /**
   * Shopify "Replace file": the new file is saved under a new name (old links are cached for a
   * year), every place that used the old one is pointed at it, and the old file is deleted. The
   * entry keeps its name and alt text. Images may change format; a video stays a video.
   */
  async replace(id: string, file: UploadedImage): Promise<MediaFileRow> {
    const row = await this.prisma.mediaFile.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('That file no longer exists.');
    const isVideo = !!detectVideo(file.buffer);
    if (row.kind === 'video' && !isVideo) {
      throw new BadRequestException(['Replace a video with an MP4 or WebM video.']);
    }
    if (row.kind === 'image' && (isVideo || !detectImage(file.buffer))) {
      throw new BadRequestException(['Replace an image with a JPG, PNG or WebP picture.']);
    }
    const folder =
      (
        [
          'products',
          'categories',
          'branding',
          'landing',
          'blog',
          'home',
          'product-video-posters',
          'library',
        ] as const
      ).find((f) => f === row.folder) ?? 'library';
    const stored: MediaReplacement = isVideo
      ? { path: await this.uploads.storeVideo(file, { record: false }), width: null, height: null }
      : await this.uploads.storeImage(file, folder, MEDIA_MAX_IMAGE_BYTES, { record: false });

    const done: MediaReplaceFn[] = [];
    try {
      for (const source of this.sources) {
        await source.replace(row.path, stored);
        done.push(source.replace);
      }
    } catch (error) {
      // put back what was already switched, and drop the new file
      for (const undo of done) {
        await undo(stored.path, { path: row.path, width: row.width, height: row.height }).catch(
          () => undefined,
        );
      }
      await this.uploads.delete(stored.path);
      this.logger.warn('media replace failed', { id, error: String(error) });
      throw new BadRequestException([
        'The file could not be replaced everywhere. Nothing was changed.',
      ]);
    }
    const updated = await this.prisma.mediaFile.update({
      where: { id },
      data: {
        path: stored.path,
        folder: stored.path.split('/')[2] ?? row.folder,
        bytes: file.size,
        width: stored.width,
        height: stored.height,
      },
    });
    // the old file: its entry now points at the new one, so only the file goes
    const old = this.uploads.fileOf(row.path);
    if (old) await unlink(old).catch(() => undefined);
    this.logger.log('media replaced', { id });
    return this.row(updated, await this.uses());
  }

  /** Library images by path (to attach to a product); unknown paths are refused. */
  async images(
    paths: string[],
  ): Promise<{ path: string; width: number | null; height: number | null }[]> {
    if (!paths.length) return [];
    const rows = await this.prisma.mediaFile.findMany({
      where: { path: { in: paths }, kind: 'image' },
      select: { path: true, width: true, height: true },
    });
    if (rows.length !== new Set(paths).size) {
      throw new BadRequestException(['A chosen image is no longer in Files.']);
    }
    return paths.map((p) => rows.find((r) => r.path === p)!);
  }
}
