import { Injectable, type OnModuleInit } from '@nestjs/common';
import type { MediaUse, StoreMenu } from '@ehans/shared';
import { PrismaService } from '../../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';
import {
  type MediaReplacement,
  MediaService,
  replaceInHtml,
  uploadsInHtml,
} from '../uploads/media.service.js';

/** Tells Content → Files where blog posts, pages, the home banners and the menu use uploaded files. */
@Injectable()
export class ContentMediaUsage implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly media: MediaService,
  ) {}

  onModuleInit(): void {
    this.media.registerUsage(
      'content',
      () => this.find(),
      (from, to) => this.replace(from, to),
    );
  }

  /** "Replace file" in Files: blog covers and bodies, pages, home banners. */
  private async replace(from: string, to: MediaReplacement): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.blogPost.updateMany({ where: { coverImage: from }, data: { coverImage: to.path } });
      for (const p of await tx.blogPost.findMany({
        where: { bodyHtml: { contains: from } },
        select: { id: true, bodyHtml: true },
      })) {
        await tx.blogPost.update({
          where: { id: p.id },
          data: { bodyHtml: replaceInHtml(p.bodyHtml, from, to.path) },
        });
      }
      for (const p of await tx.page.findMany({
        where: { bodyHtml: { contains: from } },
        select: { id: true, bodyHtml: true },
      })) {
        await tx.page.update({
          where: { id: p.id },
          data: { bodyHtml: replaceInHtml(p.bodyHtml, from, to.path) },
        });
      }
    });
    const home = await this.settings.homeContent();
    const swap = <T extends { desktop: string | null; mobile: string | null }>(x: T): T => ({
      ...x,
      desktop: x.desktop === from ? to.path : x.desktop,
      mobile: x.mobile === from ? to.path : x.mobile,
    });
    const menu = await this.settings.storeMenu();
    if (menuImages(menu).includes(from)) {
      const pic = <T extends { image?: string | null }>(x: T): T =>
        x.image === from ? { ...x, image: to.path } : x;
      await this.settings.setStoreMenu({
        ...menu,
        groups: menu.groups.map((g) => ({ ...pic(g), links: g.links.map(pic) })),
        searchCategories: menu.searchCategories.map(pic),
      });
    }
    if (
      [...home.heroSlides, ...home.gridBanners].some((x) => x.desktop === from || x.mobile === from)
    ) {
      await this.settings.setHomeContent({
        ...home,
        heroSlides: home.heroSlides.map(swap),
        gridBanners: home.gridBanners.map(swap),
      });
    }
  }

  private async find(): Promise<{ path: string; use: MediaUse }[]> {
    const [posts, pages, home, menu] = await Promise.all([
      this.prisma.blogPost.findMany({
        select: { id: true, title: true, coverImage: true, bodyHtml: true },
      }),
      this.prisma.page.findMany({ select: { id: true, title: true, bodyHtml: true } }),
      this.settings.homeContent(),
      this.settings.storeMenu(),
    ]);
    const out: { path: string; use: MediaUse }[] = [];
    for (const p of posts) {
      const use = { label: `Blog post: ${p.title}`, href: `/admin/blog/${p.id}/edit` };
      if (p.coverImage) out.push({ path: p.coverImage, use });
      for (const path of uploadsInHtml(p.bodyHtml)) out.push({ path, use });
    }
    for (const p of pages) {
      const use = { label: `Page: ${p.title}`, href: `/admin/pages/${p.id}/edit` };
      for (const path of uploadsInHtml(p.bodyHtml)) out.push({ path, use });
    }
    const banner = { label: 'Home banners', href: '/admin/home-content' };
    for (const x of [...home.heroSlides, ...home.gridBanners]) {
      for (const path of [x.desktop, x.mobile]) if (path) out.push({ path, use: banner });
    }
    const inMenu = { label: 'Menu', href: '/admin/menu' };
    for (const path of menuImages(menu)) out.push({ path, use: inMenu });
    return out;
  }
}

/** Every picture in Content → Menu (groups, their sub-categories, search tiles). */
function menuImages(menu: StoreMenu): string[] {
  return [
    ...menu.groups.flatMap((g) => [g.image, ...g.links.map((l) => l.image)]),
    ...menu.searchCategories.map((c) => c.image),
  ].filter((p): p is string => Boolean(p));
}
