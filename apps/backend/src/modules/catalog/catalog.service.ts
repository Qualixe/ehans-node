import { Injectable, NotFoundException } from '@nestjs/common';
import { HOME_GRID_PAGE_SIZE, htmlToPlainText } from '@ehans/shared';
import type {
  CatalogFeedItem,
  CategoryNode,
  HomeCatalog,
  ProductCard,
  ProductDetail,
  ProductListResponse,
  LandingProductChoice,
} from '@ehans/shared';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';
import {
  categorySummarySelect,
  productCardInclude,
  productDetailInclude,
  toProductCard,
  toProductDetail,
} from './catalog.mapper.js';
import type { ListProductsQueryDto } from './dto/list-products.query.js';

const POPULAR_SIZE = 8;
const RELATED_SIZE = 8;

const ORDER_BY: Record<string, Prisma.ProductOrderByWithRelationInput[]> = {
  // `manual` without a category falls back to the featured order
  manual: [{ isFeatured: 'desc' }, { soldCount: 'desc' }, { createdAt: 'desc' }],
  featured: [{ isFeatured: 'desc' }, { soldCount: 'desc' }, { createdAt: 'desc' }],
  newest: [{ createdAt: 'desc' }],
  'price-asc': [{ price: 'asc' }],
  'price-desc': [{ price: 'desc' }],
  'best-selling': [{ soldCount: 'desc' }],
};

@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  /** Top-level categories with their sub-categories and active product counts. */
  async categoryTree(): Promise<CategoryNode[]> {
    const categories = await this.prisma.category.findMany({
      where: { parentId: null, showInMenu: true },
      orderBy: [{ position: 'asc' }, { name: 'asc' }],
      include: {
        children: {
          where: { showInMenu: true },
          orderBy: { position: 'asc' },
          select: categorySummarySelect,
        },
      },
    });
    const ids = categories.flatMap((c) => [c.id, ...c.children.map((ch) => ch.id)]);
    const counts = await this.prisma.productCategory.groupBy({
      by: ['categoryId'],
      where: { categoryId: { in: ids }, product: { isActive: true } },
      _count: { _all: true },
    });
    const countBy = new Map(counts.map((c) => [c.categoryId, c._count._all]));
    return categories.map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      image: c.image,
      description: c.description,
      // own members; a group without its own members counts its children's
      productCount:
        countBy.get(c.id) ?? c.children.reduce((n, ch) => n + (countBy.get(ch.id) ?? 0), 0),
      children: c.children,
    }));
  }

  /** Any collection, shown in the menu or not (Content → Featured collections). */
  async collectionExists(slug: string): Promise<boolean> {
    return (await this.prisma.category.count({ where: { slug } })) > 0;
  }

  async home(): Promise<HomeCatalog> {
    // Content → Featured collections: which collection fills the home grid, and its title
    const { featured } = await this.settings.homeContent();
    const [categories, popular, trending] = await Promise.all([
      this.prisma.category.findMany({
        where: { homePosition: { not: null } },
        orderBy: { homePosition: 'asc' },
        select: categorySummarySelect,
      }),
      this.prisma.product.findMany({
        where: { isActive: true },
        orderBy: ORDER_BY['best-selling'],
        take: POPULAR_SIZE,
        include: productCardInclude,
      }),
      this.listProducts({
        category: featured.collection,
        sort: 'manual',
        pageSize: HOME_GRID_PAGE_SIZE,
      }).catch((error: unknown) => {
        if (error instanceof NotFoundException) return null;
        throw error;
      }),
    ]);

    const gridCategory = trending
      ? await this.prisma.category.findUnique({
          where: { slug: featured.collection },
          select: categorySummarySelect,
        })
      : null;

    return {
      categories,
      trending:
        trending && gridCategory
          ? {
              title: featured.title,
              category: gridCategory,
              items: trending.items,
              total: trending.total,
              pageSize: trending.pageSize,
            }
          : null,
      popular: popular.map(toProductCard),
    };
  }

  async listProducts(query: ListProductsQueryDto): Promise<ProductListResponse> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 24;
    const { where: base, categoryId } = await this.baseFilter(query);
    const where: Prisma.ProductWhereInput = {
      ...base,
      ...(query.minPrice !== undefined || query.maxPrice !== undefined
        ? { price: { gte: query.minPrice, lte: query.maxPrice } }
        : {}),
    };

    const skip = (page - 1) * pageSize;
    const manualCategoryId = query.sort === 'manual' ? categoryId : undefined;
    const pageItems = manualCategoryId
      ? // collection order: page through the collection's own memberships by position
        this.prisma.productCategory
          .findMany({
            where: { categoryId: manualCategoryId, product: where },
            orderBy: [{ position: 'asc' }, { productId: 'asc' }],
            skip,
            take: pageSize,
            include: { product: { include: productCardInclude } },
          })
          .then((rows) => rows.map((r) => r.product))
      : this.prisma.product.findMany({
          where,
          orderBy: ORDER_BY[query.sort ?? 'featured'],
          skip,
          take: pageSize,
          include: productCardInclude,
        });

    const [total, items, range] = await Promise.all([
      manualCategoryId
        ? this.prisma.productCategory.count({
            where: { categoryId: manualCategoryId, product: where },
          })
        : this.prisma.product.count({ where }),
      pageItems,
      // price range ignores the price filter so the slider bounds stay stable
      this.prisma.product.aggregate({ where: base, _min: { price: true }, _max: { price: true } }),
    ]);

    return {
      items: items.map(toProductCard),
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      priceRange: { min: range._min.price ?? 0, max: range._max.price ?? 0 },
    };
  }

  async search(q: string, limit = 8): Promise<ProductCard[]> {
    const { where } = await this.baseFilter({ q });
    const items = await this.prisma.product.findMany({
      where,
      orderBy: ORDER_BY['best-selling'],
      take: limit,
      include: productCardInclude,
    });
    return items.map(toProductCard);
  }

  async productBySlug(slug: string): Promise<ProductDetail> {
    const product = await this.prisma.product.findFirst({
      where: { slug, isActive: true },
      include: productDetailInclude,
    });
    if (!product) throw new NotFoundException('Product not found');

    const related = await this.prisma.product.findMany({
      where: { isActive: true, categoryId: product.categoryId, id: { not: product.id } },
      orderBy: ORDER_BY.featured,
      take: RELATED_SIZE,
      include: productCardInclude,
    });
    return toProductDetail(product, related.map(toProductCard));
  }

  /** Cards for these slugs (product cards inside blog posts): shop-visible only, in this order. */
  async productCardsBySlug(slugs: string[]): Promise<ProductCard[]> {
    if (!slugs.length) return [];
    const rows = await this.prisma.product.findMany({
      where: { slug: { in: slugs }, isActive: true },
      include: productCardInclude,
    });
    const cards = new Map(rows.map((r) => [r.slug, toProductCard(r)]));
    return slugs.flatMap((s) => cards.get(s) ?? []);
  }

  /**
   * Every shop-visible product for the Meta catalog feed (/feeds/meta-catalog.csv), newest
   * first. Brand falls back to the store name; the description to the short / SEO description.
   */
  async feed(): Promise<CatalogFeedItem[]> {
    const [rows, store] = await Promise.all([
      this.prisma.product.findMany({
        where: { isActive: true },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        select: {
          id: true,
          slug: true,
          name: true,
          brand: true,
          description: true,
          shortDescription: true,
          metaDescription: true,
          price: true,
          compareAtPrice: true,
          stock: true,
          allowPreorder: true,
          images: { orderBy: { position: 'asc' }, select: { path: true } },
          category: { select: { name: true } },
        },
      }),
      this.settings.store(),
    ]);
    return rows.map((p) => ({
      id: p.id,
      slug: p.slug,
      title: p.name,
      description:
        [p.description, p.shortDescription, p.metaDescription]
          .map((text) => htmlToPlainText(text ?? ''))
          .find(Boolean) ?? '',
      price: p.price,
      compareAtPrice: p.compareAtPrice,
      // pre-order products stay orderable when out of stock (as on the product cards)
      inStock: p.stock > 0 || p.allowPreorder,
      images: p.images.map((i) => i.path),
      brand: p.brand?.trim() || store.name,
      category: p.category.name,
    }));
  }

  /** Product detail by id (landing pages store the id); null when missing or inactive. */
  async productById(id: string): Promise<ProductDetail | null> {
    const row = await this.prisma.product.findFirst({
      where: { id, isActive: true },
      select: { slug: true },
    });
    return row ? this.productBySlug(row.slug) : null;
  }

  /** Every product for the admin's "which product" pickers (active first, then by name). */
  /** The newest approved reviews of a product (landing pages show real ones only). */
  async approvedReviews(
    productId: string,
    take = 6,
  ): Promise<{ name: string; rating: number; body: string; createdAt: string }[]> {
    const rows = await this.prisma.review.findMany({
      where: { productId, isApproved: true },
      orderBy: { createdAt: 'desc' },
      take,
      select: { name: true, rating: true, body: true, createdAt: true },
    });
    return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
  }

  async productChoices(): Promise<LandingProductChoice[]> {
    const rows = await this.prisma.product.findMany({
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        slug: true,
        isActive: true,
        price: true,
        compareAtPrice: true,
        images: { orderBy: { position: 'asc' }, take: 1, select: { path: true } },
        bundles: { orderBy: { quantity: 'asc' } },
      },
    });
    return rows.map((p) => ({
      id: p.id,
      name: p.name,
      slug: p.slug,
      image: p.images[0]?.path ?? null,
      isActive: p.isActive,
      price: p.price,
      compareAtPrice: p.compareAtPrice && p.compareAtPrice > p.price ? p.compareAtPrice : null,
      bundles: p.bundles.map((b) => ({
        quantity: b.quantity,
        title: b.title,
        discountPercent: b.discountPercent,
        price: b.price,
        compareAtPrice: b.compareAtPrice,
        perPieceText: b.perPieceText,
        image: b.image,
        badge: b.badge,
        freeDelivery: b.freeDelivery,
        isDefault: b.isDefault,
      })),
    }));
  }

  /** Filters shared by list, search and the price-range aggregate. */
  private async baseFilter(
    query: Pick<ListProductsQueryDto, 'category' | 'q' | 'inStock'>,
  ): Promise<{ where: Prisma.ProductWhereInput; categoryId?: string }> {
    const and: Prisma.ProductWhereInput[] = [{ isActive: true }];
    let categoryId: string | undefined;

    if (query.category) {
      const category = await this.prisma.category.findUnique({
        where: { slug: query.category },
        select: { id: true, children: { select: { id: true } } },
      });
      if (!category) throw new NotFoundException('Category not found');
      categoryId = category.id;
      // collection membership (a group collection also lists its children's members)
      and.push({
        collections: {
          some: { categoryId: { in: [category.id, ...category.children.map((c) => c.id)] } },
        },
      });
    }

    const words = (query.q ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
    for (const word of words) {
      // every typed word must match the name, a tag, or the category (same as the template search)
      and.push({
        OR: [
          { name: { contains: word, mode: 'insensitive' } },
          { tags: { has: word } },
          { category: { name: { contains: word, mode: 'insensitive' } } },
        ],
      });
    }

    if (query.inStock) and.push({ stock: { gt: 0 } });
    return { where: { AND: and }, categoryId };
  }
}
