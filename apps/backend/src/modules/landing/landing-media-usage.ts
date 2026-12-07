import { Injectable, type OnModuleInit } from '@nestjs/common';
import type { MediaUse } from '@ehans/shared';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  type MediaReplacement,
  MediaService,
  replaceInHtml,
  uploadsInHtml,
} from '../uploads/media.service.js';

/** Tells Content → Files where landing pages use uploaded files. */
@Injectable()
export class LandingMediaUsage implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly media: MediaService,
  ) {}

  onModuleInit(): void {
    this.media.registerUsage(
      'landing',
      () => this.find(),
      (from, to) => this.replace(from, to),
    );
  }

  /** "Replace file" in Files: hero pictures and page text. */
  private async replace(from: string, to: MediaReplacement): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.landingPage.updateMany({ where: { heroImage: from }, data: { heroImage: to.path } });
      for (const p of await tx.landingPage.findMany({
        where: { bodyHtml: { contains: from } },
        select: { id: true, bodyHtml: true },
      })) {
        await tx.landingPage.update({
          where: { id: p.id },
          data: { bodyHtml: replaceInHtml(p.bodyHtml!, from, to.path) },
        });
      }
      for (const p of await tx.landingPage.findMany({
        where: { customHtml: { contains: from } },
        select: { id: true, customHtml: true },
      })) {
        await tx.landingPage.update({
          where: { id: p.id },
          data: { customHtml: replaceInHtml(p.customHtml!, from, to.path) },
        });
      }
    });
  }

  private async find(): Promise<{ path: string; use: MediaUse }[]> {
    const pages = await this.prisma.landingPage.findMany({
      select: { title: true, heroImage: true, bodyHtml: true, customHtml: true },
    });
    return pages.flatMap((p) => {
      const use = { label: `Landing page: ${p.title}`, href: '/admin/landing-pages' };
      return [
        ...(p.heroImage ? [p.heroImage] : []),
        ...uploadsInHtml(p.bodyHtml),
        ...uploadsInHtml(p.customHtml),
      ].map((path) => ({
        path,
        use,
      }));
    });
  }
}
