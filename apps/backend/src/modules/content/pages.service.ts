import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { AdminContentPage, AdminUser, PageInput, PublicPage } from '@ehans/shared';
import { sanitizeHtml } from '../../common/html-sanitizer.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';

type Row = Prisma.PageGetPayload<object>;
const toPublic = (r: Row): PublicPage => ({
  slug: r.slug,
  title: r.title,
  bodyHtml: r.bodyHtml,
  metaDescription: r.metaDescription,
  updatedAt: r.updatedAt.toISOString(),
});
const toAdmin = (r: Row): AdminContentPage => ({
  id: r.id,
  title: r.title,
  slug: r.slug,
  bodyHtml: r.bodyHtml,
  metaDescription: r.metaDescription,
  isActive: r.isActive,
  position: r.position,
  updatedAt: r.updatedAt.toISOString(),
});

/** Content → Pages: the Policies page's sections, each also at /pages/<slug>. */
@Injectable()
export class PagesService {
  private readonly logger = new Logger(PagesService.name);

  constructor(private readonly prisma: PrismaService) {}

  async publicList(): Promise<PublicPage[]> {
    const rows = await this.prisma.page.findMany({
      where: { isActive: true },
      orderBy: { position: 'asc' },
    });
    return rows.map(toPublic);
  }

  async list(): Promise<AdminContentPage[]> {
    const rows = await this.prisma.page.findMany({ orderBy: { position: 'asc' } });
    return rows.map(toAdmin);
  }

  async create(input: PageInput, admin: AdminUser): Promise<AdminContentPage> {
    const last = await this.prisma.page.aggregate({ _max: { position: true } });
    const row = await this.prisma.page
      .create({ data: { ...this.data(input), position: (last._max.position ?? 0) + 1 } })
      .catch(duplicate);
    this.logger.log('page created', { pageId: row.id, staffId: admin.id });
    return toAdmin(row);
  }

  async update(id: string, input: PageInput, admin: AdminUser): Promise<AdminContentPage> {
    const row = await this.prisma.page
      .update({ where: { id }, data: this.data(input) })
      .catch(notFound)
      .catch(duplicate);
    this.logger.log('page updated', { pageId: id, staffId: admin.id });
    return toAdmin(row);
  }

  /** Swaps the page with its neighbour on the Policies page. */
  async move(id: string, direction: 'up' | 'down', admin: AdminUser): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const current = await tx.page.findUnique({ where: { id } });
      if (!current) throw new NotFoundException('Page not found');
      const neighbour = await tx.page.findFirst({
        where: {
          position: direction === 'up' ? { lt: current.position } : { gt: current.position },
        },
        orderBy: { position: direction === 'up' ? 'desc' : 'asc' },
      });
      if (!neighbour) return;
      await tx.page.update({ where: { id: current.id }, data: { position: neighbour.position } });
      await tx.page.update({ where: { id: neighbour.id }, data: { position: current.position } });
    });
    this.logger.log('page moved', { pageId: id, direction, staffId: admin.id });
  }

  async remove(id: string, admin: AdminUser): Promise<void> {
    await this.prisma.page.delete({ where: { id } }).catch(notFound);
    this.logger.log('page deleted', { pageId: id, staffId: admin.id });
  }

  private data(input: PageInput) {
    const bodyHtml = sanitizeHtml(input.bodyHtml);
    if (!bodyHtml?.replace(/<[^>]+>/g, '').trim()) {
      throw new BadRequestException(['Write the page text.']);
    }
    return {
      title: input.title,
      slug: input.slug,
      bodyHtml,
      metaDescription: input.metaDescription ?? null,
      isActive: input.isActive,
    };
  }
}

function notFound(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
    throw new NotFoundException('Page not found');
  }
  throw error;
}

function duplicate(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    throw new ConflictException(['Another page already uses this address.']);
  }
  throw error;
}
