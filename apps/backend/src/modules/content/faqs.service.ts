import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  type AdminFaq,
  type AdminUser,
  FAQ_CATEGORY_KEYS,
  type FaqCategory,
  type FaqInput,
  type PublicFaq,
} from '@ehans/shared';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';

type Row = Prisma.FaqGetPayload<object>;
const byTab = (a: Row, b: Row) =>
  FAQ_CATEGORY_KEYS.indexOf(a.category as FaqCategory) -
    FAQ_CATEGORY_KEYS.indexOf(b.category as FaqCategory) || a.position - b.position;

/** Content → FAQs: the FAQ page's questions, by tab and in the order staff set. */
@Injectable()
export class FaqsService {
  private readonly logger = new Logger(FaqsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async publicList(): Promise<PublicFaq[]> {
    const rows = await this.prisma.faq.findMany({ where: { isActive: true } });
    return rows.sort(byTab).map((r) => ({
      id: r.id,
      category: r.category as FaqCategory,
      question: r.question,
      answer: r.answer,
    }));
  }

  async list(): Promise<AdminFaq[]> {
    const rows = await this.prisma.faq.findMany();
    return rows.sort(byTab).map(toAdmin);
  }

  async create(input: FaqInput, admin: AdminUser): Promise<AdminFaq> {
    // new questions go to the end of their tab
    const last = await this.prisma.faq.aggregate({
      where: { category: input.category },
      _max: { position: true },
    });
    const row = await this.prisma.faq.create({
      data: { ...input, position: (last._max.position ?? 0) + 1 },
    });
    this.logger.log('faq created', { faqId: row.id, staffId: admin.id });
    return toAdmin(row);
  }

  async update(id: string, input: FaqInput, admin: AdminUser): Promise<AdminFaq> {
    const current = await this.prisma.faq.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('FAQ not found');
    let position = current.position;
    if (current.category !== input.category) {
      const last = await this.prisma.faq.aggregate({
        where: { category: input.category },
        _max: { position: true },
      });
      position = (last._max.position ?? 0) + 1;
    }
    const row = await this.prisma.faq.update({ where: { id }, data: { ...input, position } });
    this.logger.log('faq updated', { faqId: id, staffId: admin.id });
    return toAdmin(row);
  }

  /** Swaps the question with its neighbour inside the same tab. */
  async move(id: string, direction: 'up' | 'down', admin: AdminUser): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const current = await tx.faq.findUnique({ where: { id } });
      if (!current) throw new NotFoundException('FAQ not found');
      const neighbour = await tx.faq.findFirst({
        where: {
          category: current.category,
          position: direction === 'up' ? { lt: current.position } : { gt: current.position },
        },
        orderBy: { position: direction === 'up' ? 'desc' : 'asc' },
      });
      if (!neighbour) return;
      await tx.faq.update({ where: { id: current.id }, data: { position: neighbour.position } });
      await tx.faq.update({ where: { id: neighbour.id }, data: { position: current.position } });
    });
    this.logger.log('faq moved', { faqId: id, direction, staffId: admin.id });
  }

  async remove(id: string, admin: AdminUser): Promise<void> {
    await this.prisma.faq.delete({ where: { id } }).catch((error: unknown) => {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new NotFoundException('FAQ not found');
      }
      throw error;
    });
    this.logger.log('faq deleted', { faqId: id, staffId: admin.id });
  }
}

function toAdmin(r: Row): AdminFaq {
  return {
    id: r.id,
    category: r.category as FaqCategory,
    question: r.question,
    answer: r.answer,
    isActive: r.isActive,
    position: r.position,
  };
}
