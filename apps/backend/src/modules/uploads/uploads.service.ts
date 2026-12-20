import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { detectImage } from './image-file.js';
import { checkSvg } from './svg-file.js';

/** Upload limit per image (glowy: max:2048 KB; product images allow 4096 KB). */
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const MAX_PRODUCT_IMAGE_BYTES = 4 * 1024 * 1024;
/** Product videos ("ভিডিওতে দেখুন" on the product page): MP4 or WebM, up to 40 MB each. */
export const MAX_PRODUCT_VIDEO_BYTES = 40 * 1024 * 1024;
/** Where product videos are kept; their public paths look like /uploads/product-videos/<uuid>.mp4. */
export const PRODUCT_VIDEO_PATH = /^\/uploads\/product-videos\/[0-9a-f-]{36}\.(mp4|webm)$/;
/**
 * A product video's cover picture: uploaded, a frame taken from the video in the admin, or any
 * image from Content → Files.
 */
export const PRODUCT_VIDEO_POSTER_PATH = /^\/uploads\/[a-z-]+\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$/;
/** Folders whose files are listed in Content → Files (staff photos are private: not listed). */
export const LIBRARY_FOLDERS = [
  'library',
  'products',
  'product-videos',
  'product-video-posters',
  'categories',
  'branding',
  'landing',
  'blog',
  'home',
] as const;

/** MP4 (ISO "ftyp" box, not QuickTime) or WebM (EBML header), from the first bytes. */
export function detectVideo(buffer: Buffer): 'mp4' | 'webm' | null {
  if (buffer.length >= 12 && buffer.toString('latin1', 4, 8) === 'ftyp') {
    // QuickTime .mov files only play in Safari
    return buffer.toString('latin1', 8, 12) === 'qt  ' ? null : 'mp4';
  }
  if (buffer.length >= 4 && buffer.readUInt32BE(0) === 0x1a45dfa3) return 'webm';
  return null;
}
/** Public URL prefix of uploaded files (the storefront proxies it to the API). */
export const UPLOADS_URL_PREFIX = '/uploads/';

/** The parts of a multipart file (multer, via @UploadedFile()) the uploader uses. */
export interface UploadedImage {
  buffer: Buffer;
  size: number;
  /** the name on the uploader's computer (multer), shown in Content → Files */
  originalname?: string;
}

export interface StoredImage {
  path: string;
  width: number | null;
  height: number | null;
}

/**
 * Admin image uploads (glowy's ImageUploader): keeps the original file under a random name in
 * UPLOADS_DIR/<folder>/ and only ever deletes files it stored itself.
 */
@Injectable()
export class UploadsService {
  private readonly logger = new Logger(UploadsService.name);
  readonly root: string;

  constructor(
    config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
  ) {
    this.root = path.resolve(config.get('UPLOADS_DIR', { infer: true }));
  }

  /** Adds a stored file to Content → Files; a failure here never fails the upload. */
  private async record(entry: {
    path: string;
    kind: 'image' | 'video';
    folder: string;
    name?: string;
    bytes: number;
    width?: number | null;
    height?: number | null;
  }): Promise<void> {
    if (!(LIBRARY_FOLDERS as readonly string[]).includes(entry.folder)) return;
    const name = (entry.name ?? '').trim().slice(0, 200) || path.basename(entry.path);
    try {
      await this.prisma.mediaFile.create({
        data: {
          path: entry.path,
          kind: entry.kind,
          folder: entry.folder,
          name,
          bytes: entry.bytes,
          width: entry.width ?? null,
          height: entry.height ?? null,
        },
      });
    } catch (error) {
      this.logger.warn('media file not recorded', { path: entry.path, error: String(error) });
    }
  }

  async storeImage(
    file: UploadedImage,
    folder:
      | 'categories'
      | 'products'
      | 'branding'
      | 'landing'
      | 'blog'
      | 'home'
      | 'avatars'
      | 'accounts'
      | 'product-video-posters'
      | 'library',
    maxBytes = MAX_IMAGE_BYTES,
    /**
     * svg: also accept a safe SVG (checkSvg); only for artwork shown through <img>, like the logo.
     * record: false = don't add it to Content → Files (a file replacing one already there).
     */
    options: { svg?: boolean; record?: boolean } = {},
  ): Promise<StoredImage> {
    if (file.size > maxBytes) {
      throw new BadRequestException(
        `The image may not be greater than ${Math.round(maxBytes / 1024)} kilobytes.`,
      );
    }
    let image: { ext: string; width: number | null; height: number | null } | null = detectImage(
      file.buffer,
    );
    if (!image && options.svg) {
      const svg = checkSvg(file.buffer);
      if (svg && !svg.ok) throw new BadRequestException(svg.reason);
      image = svg?.image ?? null;
    }
    if (!image) {
      throw new BadRequestException(
        `The image must be a file of type: jpg, jpeg, png, webp${options.svg ? ', svg' : ''}.`,
      );
    }

    const name = `${randomUUID()}.${image.ext}`;
    const dir = path.join(this.root, folder);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, name), file.buffer, { flag: 'wx' });
    this.logger.log('image uploaded', { folder, bytes: file.size });
    const stored = {
      path: `${UPLOADS_URL_PREFIX}${folder}/${name}`,
      width: image.width,
      height: image.height,
    };
    if (options.record !== false)
      await this.record({
        ...stored,
        kind: 'image',
        folder,
        name: file.originalname,
        bytes: file.size,
      });
    return stored;
  }

  /** Stores a product video under a random name; returns its public path. */
  async storeVideo(file: UploadedImage, options: { record?: boolean } = {}): Promise<string> {
    if (file.size > MAX_PRODUCT_VIDEO_BYTES) {
      throw new BadRequestException(
        `The video may not be greater than ${MAX_PRODUCT_VIDEO_BYTES / 1024 / 1024} MB.`,
      );
    }
    const ext = detectVideo(file.buffer);
    if (!ext) throw new BadRequestException('The video must be an MP4 or WebM file.');
    const name = `${randomUUID()}.${ext}`;
    const dir = path.join(this.root, 'product-videos');
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, name), file.buffer, { flag: 'wx' });
    this.logger.log('video uploaded', { bytes: file.size });
    const stored = `${UPLOADS_URL_PREFIX}product-videos/${name}`;
    if (options.record !== false)
      await this.record({
        path: stored,
        kind: 'video',
        folder: 'product-videos',
        name: file.originalname,
        bytes: file.size,
      });
    return stored;
  }

  /**
   * Deletes an uploaded file and its Content → Files entry; template/live assets (not under
   * /uploads/) are never touched. Only for files just stored by a save that then failed, staff
   * photos, and deletes made from Files: files a page stops using stay in Files.
   */
  async delete(publicPath: string | null | undefined): Promise<void> {
    if (!publicPath?.startsWith(UPLOADS_URL_PREFIX)) return;
    const file = this.fileOf(publicPath);
    if (!file) return; // never outside the uploads folder
    await unlink(file).catch(() => undefined);
    await this.prisma.mediaFile.deleteMany({ where: { path: publicPath } }).catch(() => undefined);
  }

  /** The file on disk for a public /uploads/… path, or null when it points outside the folder. */
  fileOf(publicPath: string): string | null {
    const file = path.resolve(this.root, publicPath.slice(UPLOADS_URL_PREFIX.length));
    return file.startsWith(this.root + path.sep) ? file : null;
  }
}
