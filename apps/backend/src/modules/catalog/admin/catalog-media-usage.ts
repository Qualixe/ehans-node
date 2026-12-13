import { Injectable, type OnModuleInit } from '@nestjs/common';
import type { MediaUse } from '@ehans/shared';
import { PrismaService } from '../../../prisma/prisma.service.js';
import {
  type MediaReplacement,
  MediaService,
  replaceInHtml,
  uploadsInHtml,
} from '../../uploads/media.service.js';
import { videosOf } from '../catalog.mapper.js';

/** Tells Content → Files where products and categories use uploaded files. */
@Injectable()
export class CatalogMediaUsage implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
  ) {}

  onModuleInit(): void {
    this.media.registerUsage(
      'catalog',
      () => this.find(),
      (from, to) => this.replace(from, to),
    );
  }

  /** "Replace file" in Files: product images, bundle pictures, videos, covers, descriptions and collections. */
  private async replace(from: string, to: MediaReplacement): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.productImage.updateMany({
        where: { path: from },
        data: { path: to.path, width: to.width, height: to.height },
      });
      await tx.category.updateMany({ where: { image: from }, data: { image: to.path } });
      await tx.productBundle.updateMany({ where: { image: from }, data: { image: to.path } });
      const products = await tx.product.findMany({
        select: { id: true, videos: true, description: true },
      });
      for (const p of products) {
        const videos = videosOf(p.videos);
        const usesVideo = videos.some((v) => v.src === from || v.poster === from);
        const inText = !!p.description?.includes(from);
        if (!usesVideo && !inText) continue;
        await tx.product.update({
          where: { id: p.id },
          data: {
            ...(usesVideo
              ? {
                  videos: videos.map((v) => ({
                    src: v.src === from ? to.path : v.src,
                    poster: v.poster === from ? to.path : v.poster,
                  })),
                }
              : {}),
            ...(inText ? { description: replaceInHtml(p.description!, from, to.path) } : {}),
          },
        });
      }
    });
  }

  private async find(): Promise<{ path: string; use: MediaUse }[]> {
    const [products, categories] = await Promise.all([
      this.prisma.product.findMany({
        select: {
          id: true,
          name: true,
          videos: true,
          description: true,
          images: { select: { path: true } },
          bundles: { where: { image: { not: null } }, select: { image: true } },
        },
      }),
      this.prisma.category.findMany({
        where: { image: { startsWith: '/uploads/' } },
        select: { id: true, name: true, image: true },
      }),
    ]);
    const out: { path: string; use: MediaUse }[] = [];
    for (const p of products) {
      const use = { label: `Product: ${p.name}`, href: `/admin/products/${p.id}/edit` };
      for (const image of p.images) out.push({ path: image.path, use });
      for (const b of p.bundles) out.push({ path: b.image!, use });
      for (const v of videosOf(p.videos)) {
        out.push({ path: v.src, use });
        if (v.poster) out.push({ path: v.poster, use });
      }
      for (const path of uploadsInHtml(p.description)) out.push({ path, use });
    }
    for (const c of categories) {
      out.push({
        path: c.image!,
        use: { label: `Collection: ${c.name}`, href: `/admin/categories/${c.id}/edit` },
      });
    }
    return out;
  }
}
