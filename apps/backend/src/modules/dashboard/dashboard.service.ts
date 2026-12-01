import { Injectable } from '@nestjs/common';
import {
  type AdminNavigation,
  type AdminSearchResults,
  type AdminUser,
  type DashboardMetrics,
  type DashboardRange,
  canView,
} from '@ehans/shared';
import { InboxService } from '../inbox/inbox.service.js';
import { BlogService } from '../content/blog.service.js';
import { MessagesService } from '../content/messages.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { ProductsAdminService } from '../catalog/admin/products-admin.service.js';
import { CatalogStatsService } from '../catalog/catalog-stats.service.js';
import { OrderStatsService } from '../orders/order-stats.service.js';

/** Admin overview (glowy DashboardController + DashboardMetrics) and navigation badges. */
@Injectable()
export class DashboardService {
  constructor(
    private readonly orders: OrderStatsService,
    private readonly catalog: CatalogStatsService,
    private readonly products: ProductsAdminService,
    private readonly settings: SettingsService,
    private readonly messages: MessagesService,
    private readonly blog: BlogService,
    private readonly inbox: InboxService,
  ) {}

  /** glowy SearchController: products and orders, each only when the admin may open it. */
  async search(admin: AdminUser, raw: string): Promise<AdminSearchResults> {
    const term = raw.trim().slice(0, 100);
    if (!term) return { term, products: [], orders: [] };
    const [products, orders] = await Promise.all([
      canView(admin, 'products') ? this.products.search(term) : [],
      canView(admin, 'orders') ? this.orders.search(term) : [],
    ]);
    return { term, products, orders };
  }

  async metrics(range: DashboardRange): Promise<DashboardMetrics> {
    const [orders, lowStock, store] = await Promise.all([
      this.orders.dashboard(range),
      this.catalog.lowStock(),
      this.settings.store(),
    ]);
    return {
      ...orders,
      storeStatus: store.status,
      aov: { ...orders.aov, target: store.aovTarget },
      lowStock,
    };
  }

  /** Only counts what this admin may see, so badges never leak data from other sections. */
  async navigation(admin: AdminUser): Promise<AdminNavigation> {
    const orders = canView(admin, 'orders');
    const products = canView(admin, 'products');
    const content = canView(admin, 'content');
    const [
      pendingOrders,
      lowStock,
      pendingReviews,
      unreadMessages,
      pendingComments,
      inboxUnread,
      ...feeds
    ] = await Promise.all([
      orders ? this.orders.pendingCount() : 0,
      products || canView(admin, 'inventory') ? this.catalog.lowStockCount() : 0,
      products ? this.catalog.pendingReviewCount() : 0,
      content ? this.messages.unreadCount() : 0,
      content ? this.blog.pendingCommentCount() : 0,
      orders ? this.inbox.unreadCount() : 0,
      orders ? this.orders.pendingNotifications() : [],
      orders ? this.inbox.unreadNotifications() : [],
      content ? this.messages.unreadNotifications() : [],
      products ? this.catalog.pendingReviewNotifications() : [],
      content ? this.blog.pendingCommentNotifications() : [],
    ]);
    const notifications = feeds
      .flat()
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 25);
    return {
      counts: {
        pendingOrders,
        lowStock,
        pendingReviews,
        pendingComments,
        unreadMessages,
        inboxUnread,
      },
      notifications,
    };
  }
}
