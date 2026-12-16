import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type {
  AdminBlogComment,
  AdminBlogPost,
  AdminUser,
  AdminNotification,
  BlogCard,
  BlogCategory,
  BlogCommentInput,
  CommentFilter,
  CommentsPage,
  PublicBlogPost,
} from '@ehans/shared';
import { BLOG_PRODUCT_BLOCK, sanitizeHtml } from '../../common/html-sanitizer.js';
import { fetchRemoteImage } from '../../common/remote-image.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PushService } from '../push/push.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { LoginThrottle } from '../auth/login-throttle.js';
import { CatalogService } from '../catalog/catalog.service.js';
import {
  MAX_PRODUCT_IMAGE_BYTES,
  type StoredImage,
  type UploadedImage,
  UploadsService,
} from '../uploads/uploads.service.js';
import type { BlogPostDto } from './dto/blog.dto.js';

const COMMENTS_PAGE = 20;
const WORDS_PER_MINUTE = 200;

type PostRow = Prisma.BlogPostGetPayload<object>;

const textOf = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
export const readMinutes = (html: string) =>
  Math.max(1, Math.ceil(textOf(html).split(' ').filter(Boolean).length / WORDS_PER_MINUTE));

/** Gives every h2 an id (section-1, …) and lists them for "In this article". */
export function withToc(html: string): { html: string; toc: { id: string; text: string }[] } {
  const toc: { id: string; text: string }[] = [];
  const out = html.replace(/<h2>([\s\S]*?)<\/h2>/g, (_m, inner: string) => {
    const id = `section-${toc.length + 1}`;
    toc.push({ id, text: textOf(inner).replace(/^\d+\.\s*/, '') });
    return `<h2 id="${id}">${inner}</h2>`;
  });
  return { html: out, toc };
}

const toCard = (r: PostRow): BlogCard => ({
  slug: r.slug,
  title: r.title,
  category: r.category as BlogCategory,
  excerpt: r.excerpt,
  highlights: r.highlights,
  coverImage: r.coverImage,
  publishedAt: (r.publishedAt ?? r.createdAt).toISOString(),
  readMinutes: readMinutes(r.bodyHtml),
  isFeatured: r.isFeatured,
});

/**
 * Content → Blog posts and Comments: articles at /blog/<slug> and readers' comments, shown once
 * staff approve them. Exported for the sidebar's pending-comments badge.
 */
@Injectable()
export class BlogService {
  private readonly logger = new Logger(BlogService.name);
  /** 3 comments per 10 minutes from one network. */
  private readonly throttle = new LoginThrottle(3, 10 * 60_000);

  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogService,
    private readonly uploads: UploadsService,
    private readonly push: PushService,
  ) {}

  private published() {
    return { publishedAt: { not: null, lte: new Date() } } satisfies Prisma.BlogPostWhereInput;
  }

  // ---------------------------------------------------------------- public

  async cards(): Promise<BlogCard[]> {
    const rows = await this.prisma.blogPost.findMany({
      where: this.published(),
      orderBy: { publishedAt: 'desc' },
    });
    return rows.map(toCard);
  }

  async post(slug: string): Promise<PublicBlogPost> {
    const row = await this.prisma.blogPost.findFirst({ where: { slug, ...this.published() } });
    if (!row) throw new NotFoundException('Article not found');
    const slugs = [...new Set([...row.bodyHtml.matchAll(BLOG_PRODUCT_BLOCK)].map((m) => m[1]!))];
    const [previous, next, comments, product, products] = await Promise.all([
      this.prisma.blogPost.findFirst({
        where: { ...this.published(), publishedAt: { lt: row.publishedAt! } },
        orderBy: { publishedAt: 'desc' },
        select: { slug: true, title: true },
      }),
      this.prisma.blogPost.findFirst({
        where: { publishedAt: { gt: row.publishedAt!, lte: new Date() } },
        orderBy: { publishedAt: 'asc' },
        select: { slug: true, title: true },
      }),
      this.prisma.blogComment.findMany({
        where: { postId: row.id, approved: true },
        orderBy: { createdAt: 'asc' },
      }),
      row.productId ? this.catalog.productById(row.productId) : null,
      this.catalog.productCardsBySlug(slugs),
    ]);
    const { html, toc } = withToc(row.bodyHtml);
    return {
      ...toCard(row),
      bodyHtml: html,
      toc,
      product: product
        ? {
            name: product.name,
            slug: product.slug,
            image: product.images[0]?.url ?? null,
            price: product.price,
          }
        : null,
      products,
      previous,
      next,
      comments: comments.map((c) => ({
        id: c.id,
        name: c.name,
        body: c.body,
        createdAt: c.createdAt.toISOString(),
      })),
    };
  }

  async addComment(slug: string, input: BlogCommentInput, ip: string | undefined): Promise<void> {
    const key = ip ?? 'unknown';
    const wait = this.throttle.retryAfter(key);
    if (wait > 0) {
      throw new HttpException(
        `Too many comments from your network. Please try again in ${Math.ceil(wait / 60)} minutes.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const post = await this.prisma.blogPost.findFirst({
      where: { slug, ...this.published() },
      select: { id: true, title: true },
    });
    if (!post) throw new NotFoundException('Article not found');
    this.throttle.hit(key);
    const row = await this.prisma.blogComment.create({
      data: {
        postId: post.id,
        name: input.name,
        body: input.body,
        ipAddress: ip?.slice(0, 45) ?? null,
      },
      select: { id: true },
    });
    this.logger.log('blog comment received', { commentId: row.id });
    this.push.comment({ name: input.name, body: input.body, post: post.title });
  }

  // ---------------------------------------------------------------- admin: posts

  async list(): Promise<AdminBlogPost[]> {
    const [rows, counts] = await Promise.all([
      this.prisma.blogPost.findMany({
        orderBy: [{ publishedAt: { sort: 'desc', nulls: 'first' } }, { createdAt: 'desc' }],
        include: { product: { select: { id: true, name: true } } },
      }),
      this.prisma.blogComment.groupBy({ by: ['postId', 'approved'], _count: { _all: true } }),
    ]);
    return rows.map((r) => ({
      ...this.toAdmin(r),
      product: r.product,
      comments: {
        approved: counts.find((c) => c.postId === r.id && c.approved)?._count._all ?? 0,
        pending: counts.find((c) => c.postId === r.id && !c.approved)?._count._all ?? 0,
      },
    }));
  }

  async get(id: string): Promise<AdminBlogPost> {
    const post = (await this.list()).find((p) => p.id === id);
    if (!post) throw new NotFoundException('Article not found');
    return post;
  }

  products() {
    return this.catalog.productChoices();
  }

  /** A picture placed inside an article (the editor's Image button). */
  async storeImage(image: UploadedImage | undefined): Promise<StoredImage> {
    if (!image) throw new BadRequestException('Choose an image.');
    return this.uploads.storeImage(image, 'blog', MAX_PRODUCT_IMAGE_BYTES);
  }

  /** A picture pasted from another site: download it (public https only) and store it. */
  async copyImage(url: string) {
    const buffer = await fetchRemoteImage(url, MAX_PRODUCT_IMAGE_BYTES);
    const name = decodeURIComponent(new URL(url).pathname.split('/').pop() ?? '').slice(0, 120);
    return this.uploads.storeImage(
      { buffer, size: buffer.length, originalname: name || 'pasted picture' },
      'blog',
      MAX_PRODUCT_IMAGE_BYTES,
    );
  }

  async create(input: BlogPostDto, image: UploadedImage | undefined, admin: AdminUser) {
    const data = this.data(input);
    const coverImage = image ? (await this.uploads.storeImage(image, 'blog')).path : null;
    const row = await this.prisma.blogPost
      .create({
        data: { ...data, coverImage, publishedAt: input.published ? new Date() : null },
      })
      .catch(async (error: unknown) => {
        await this.uploads.delete(coverImage);
        return duplicate(error);
      });
    this.logger.log('blog post created', { postId: row.id, staffId: admin.id });
    return this.get(row.id);
  }

  async update(id: string, input: BlogPostDto, image: UploadedImage | undefined, admin: AdminUser) {
    const current = await this.prisma.blogPost.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('Article not found');
    const data = this.data(input);
    const uploaded = image ? (await this.uploads.storeImage(image, 'blog')).path : null;
    const coverImage = uploaded ?? (input.removeCover ? null : current.coverImage);
    // keep the original publish date when it stays published
    const publishedAt = input.published ? (current.publishedAt ?? new Date()) : null;
    await this.prisma.blogPost
      .update({ where: { id }, data: { ...data, coverImage, publishedAt } })
      .catch(async (error: unknown) => {
        await this.uploads.delete(uploaded);
        return duplicate(error);
      });
    // the old file stays in Content → Files (it may be used elsewhere)
    this.logger.log('blog post updated', { postId: id, staffId: admin.id });
    return this.get(id);
  }

  async remove(id: string, admin: AdminUser): Promise<void> {
    // its cover stays in Content → Files
    await this.prisma.blogPost
      .delete({ where: { id }, select: { id: true } })
      .catch(notFound('Article'));
    this.logger.log('blog post deleted', { postId: id, staffId: admin.id });
  }

  // ---------------------------------------------------------------- admin: comments

  async comments(filter: CommentFilter, page: number): Promise<CommentsPage> {
    const where: Prisma.BlogCommentWhereInput =
      filter === 'all' ? {} : { approved: filter === 'approved' };
    const [total, rows, pending, approved] = await Promise.all([
      this.prisma.blogComment.count({ where }),
      this.prisma.blogComment.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * COMMENTS_PAGE,
        take: COMMENTS_PAGE,
        include: { post: { select: { slug: true, title: true } } },
      }),
      this.prisma.blogComment.count({ where: { approved: false } }),
      this.prisma.blogComment.count({ where: { approved: true } }),
    ]);
    return {
      items: rows.map((c): AdminBlogComment => ({
        id: c.id,
        name: c.name,
        body: c.body,
        approved: c.approved,
        createdAt: c.createdAt.toISOString(),
        post: c.post,
      })),
      page,
      pageSize: COMMENTS_PAGE,
      total,
      totalPages: Math.max(1, Math.ceil(total / COMMENTS_PAGE)),
      counts: { pending, approved },
    };
  }

  async setApproved(id: string, approved: boolean, admin: AdminUser): Promise<void> {
    await this.prisma.blogComment
      .update({ where: { id }, data: { approved } })
      .catch(notFound('Comment'));
    this.logger.log(approved ? 'comment approved' : 'comment hidden', {
      commentId: id,
      staffId: admin.id,
    });
  }

  async removeComment(id: string, admin: AdminUser): Promise<void> {
    await this.prisma.blogComment.delete({ where: { id } }).catch(notFound('Comment'));
    this.logger.log('comment deleted', { commentId: id, staffId: admin.id });
  }

  /** Sidebar badge. */
  /** Bell feed: comments waiting for approval, newest first. */
  async pendingCommentNotifications(limit = 10): Promise<AdminNotification[]> {
    const rows = await this.prisma.blogComment.findMany({
      where: { approved: false },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: {
        id: true,
        name: true,
        body: true,
        createdAt: true,
        post: { select: { title: true } },
      },
    });
    return rows.map((c) => ({
      id: `comment:${c.id}`,
      kind: 'comment',
      title: `Comment from ${c.name}`,
      text: `On “${c.post.title}”: ${c.body}`.slice(0, 120),
      href: '/admin/comments',
      at: c.createdAt.toISOString(),
    }));
  }

  pendingCommentCount(): Promise<number> {
    return this.prisma.blogComment.count({ where: { approved: false } });
  }

  // ---------------------------------------------------------------- helpers

  private data(input: BlogPostDto) {
    const bodyHtml = sanitizeHtml(input.bodyHtml, { blog: true });
    if (!bodyHtml || !textOf(bodyHtml)) throw new BadRequestException(['Write the article.']);
    return {
      title: input.title,
      slug: input.slug,
      category: input.category,
      excerpt: input.excerpt,
      bodyHtml,
      highlights: input.highlights.map((h) => h.trim()).filter(Boolean),
      productId: input.productId ?? null,
      isFeatured: input.isFeatured,
    };
  }

  private toAdmin(r: PostRow): Omit<AdminBlogPost, 'product' | 'comments'> {
    return {
      id: r.id,
      title: r.title,
      slug: r.slug,
      category: r.category as BlogCategory,
      excerpt: r.excerpt,
      bodyHtml: r.bodyHtml,
      highlights: r.highlights,
      productId: r.productId,
      isFeatured: r.isFeatured,
      published: r.publishedAt !== null,
      coverImage: r.coverImage,
      publishedAt: r.publishedAt?.toISOString() ?? null,
      readMinutes: readMinutes(r.bodyHtml),
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    };
  }
}

const notFound =
  (what: string) =>
  (error: unknown): never => {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      throw new NotFoundException(`${what} not found`);
    }
    throw error;
  };

function duplicate(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    throw new ConflictException(['Another article already uses this address.']);
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
    throw new BadRequestException(['Choose a product from the list.']);
  }
  throw error;
}
