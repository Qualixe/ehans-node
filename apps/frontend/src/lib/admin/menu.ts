import {
  type AdminNavigation,
  type AdminSection,
  type AdminUser,
  canManage,
  canView,
} from '@ehans/shared';
import type { DemoIconName } from '@/components/admin/demo-icon';

/**
 * The admin sidebar: the Order Panel demo's grouped menu (Overview, Sales, Fulfilment, Finance,
 * Growth, People, Security, System), pointed at the real screens. Entries with `children` show
 * them as tabs above the page (Products & stock, Content, Settings).
 */
export interface MenuChild {
  label: string;
  href: string;
  can?: string;
}

export interface MenuItem {
  label: string;
  group: string;
  icon: DemoIconName;
  can?: string;
  href: string;
  /** Path prefixes that mark the item active ("/admin" itself matches exactly). */
  active: string[];
  /** Sidebar count: red for work waiting, grey ("soft") for information. */
  badge?: string | null;
  badgeSoft?: boolean;
  /** Line under the page title (demo SUBTITLES). */
  subtitle: string;
  children?: MenuChild[];
}

/** Modules on the menu that are not ported yet (slug → name). */
export const COMING_SOON: Record<string, string> = {
  reports: 'Reports',
  shipping: 'Shipping & Delivery',
  'fraud-security': 'Fraud & Security',
  'auto-dialer': 'Auto Dialer',
  marketing: 'Marketing',
  'modules-tools': 'Modules & Tools',
};

export const soon = (slug: string) => `/admin/modules/${slug}`;

export function buildMenu(counts: AdminNavigation['counts']): MenuItem[] {
  const content = counts.unreadMessages + counts.pendingComments;
  return [
    {
      label: 'Dashboard',
      group: 'Overview',
      can: 'analytics',
      icon: 'grid',
      href: '/admin',
      active: ['/admin'],
      subtitle: 'Today at a glance across orders, couriers and teams',
    },
    {
      label: 'Reports',
      group: 'Overview',
      can: 'analytics',
      icon: 'hist',
      href: '/admin/reports',
      active: ['/admin/reports'],
      subtitle: 'Sales, profit and performance broken down every way',
    },
    {
      label: 'Inbox',
      group: 'Overview',
      can: 'orders',
      icon: 'msg',
      href: '/admin/inbox',
      active: ['/admin/inbox'],
      badge: counts.inboxUnread ? String(counts.inboxUnread) : null,
      subtitle: 'Messenger, Instagram and WhatsApp messages in one place',
    },
    {
      label: 'Orders',
      group: 'Sales',
      can: 'orders',
      icon: 'bag',
      href: '/admin/orders',
      active: ['/admin/orders'],
      badge: counts.pendingOrders ? String(counts.pendingOrders) : null,
      subtitle: 'Confirm, check, assign courier and track every order',
    },
    {
      label: 'Incomplete orders',
      group: 'Sales',
      can: 'orders',
      icon: 'cartx',
      href: '/admin/orders/incomplete',
      active: ['/admin/orders/incomplete'],
      subtitle: 'Checkouts that stopped before the order was placed',
    },
    {
      label: 'POS · Manual order',
      group: 'Sales',
      can: 'pos',
      icon: 'pos',
      href: '/admin/pos',
      active: ['/admin/pos'],
      subtitle: 'Add an order taken by phone, Facebook or WhatsApp',
    },
    {
      label: 'Discounts & coupons',
      group: 'Sales',
      can: 'marketing',
      icon: 'tag',
      href: '/admin/coupons',
      active: ['/admin/coupons', '/admin/discounts'],
      subtitle: 'Coupon codes and automatic offers',
    },
    {
      label: 'Courier & COD',
      group: 'Fulfilment',
      can: 'orders',
      icon: 'truck',
      href: '/admin/shipments',
      active: ['/admin/shipments'],
      subtitle: 'Parcels with couriers and cash still to collect',
    },
    {
      label: 'Products & stock',
      group: 'Fulfilment',
      can: 'products',
      icon: 'box',
      href: '/admin/products',
      active: ['/admin/products', '/admin/categories', '/admin/reviews', '/admin/inventory'],
      badge: counts.lowStock ? String(counts.lowStock) : null,
      badgeSoft: true,
      subtitle: 'Prices and stock left for every product',
      children: [
        { label: 'Products', href: '/admin/products' },
        { label: 'Categories', href: '/admin/categories' },
        { label: 'Stock levels', can: 'inventory', href: '/admin/inventory' },
        {
          label: `Reviews${counts.pendingReviews ? ` (${counts.pendingReviews})` : ''}`,
          href: '/admin/reviews',
        },
      ],
    },
    {
      label: 'Profit & cash flow',
      group: 'Finance',
      can: 'accounts',
      icon: 'cash',
      href: '/admin/accounts/profit-loss',
      active: ['/admin/accounts/profit-loss'],
      subtitle: 'Sales, costs, ad spend and what is really left as profit',
    },
    {
      label: 'Income & expenses',
      group: 'Finance',
      can: 'accounts',
      icon: 'note',
      href: '/admin/accounts/transactions',
      active: ['/admin/accounts/transactions', '/admin/accounts/new'],
      subtitle: 'Every taka in and out, by account and category',
    },
    {
      label: 'Accounts',
      group: 'Finance',
      can: 'accounts',
      icon: 'bank',
      href: '/admin/accounts',
      active: ['/admin/accounts'],
      subtitle: 'Balances, statements and transfers for every account',
    },
    {
      label: 'Profit calculator',
      group: 'Finance',
      can: 'accounts',
      icon: 'calc',
      href: '/admin/accounts/calculator',
      active: ['/admin/accounts/calculator'],
      subtitle: 'Work out the real profit on a product before you run ads',
    },
    {
      label: 'Marketing',
      group: 'Growth',
      can: 'marketing',
      icon: 'mega',
      href: '/admin/marketing',
      active: ['/admin/marketing', soon('marketing')],
      subtitle: 'Ad campaigns, SMS and customer follow-up',
    },
    {
      label: 'Landing pages',
      group: 'Growth',
      can: 'marketing',
      icon: 'globe',
      href: '/admin/landing-pages',
      active: ['/admin/landing-pages'],
      subtitle: 'Build and manage product landing pages',
    },
    {
      label: 'Content',
      group: 'Growth',
      can: 'content',
      icon: 'image',
      href: '/admin/home-content',
      active: [
        '/admin/home-content',
        '/admin/footer',
        '/admin/blog',
        '/admin/pages',
        '/admin/comments',
        '/admin/faqs',
        '/admin/messages',
      ],
      badge: content ? String(content) : null,
      badgeSoft: true,
      subtitle: 'Announcement bar, banners and store pages',
      children: [
        { label: 'Home banners', href: '/admin/home-content' },
        { label: 'Footer', href: '/admin/footer' },
        { label: 'Blog posts', href: '/admin/blog' },
        { label: 'Pages', href: '/admin/pages' },
        {
          label: `Comments${counts.pendingComments ? ` (${counts.pendingComments})` : ''}`,
          href: '/admin/comments',
        },
        { label: 'FAQs', href: '/admin/faqs' },
        {
          label: `Messages${counts.unreadMessages ? ` (${counts.unreadMessages})` : ''}`,
          href: '/admin/messages',
        },
      ],
    },
    {
      label: 'Customers',
      group: 'People',
      can: 'customers',
      icon: 'users',
      href: '/admin/customers',
      active: ['/admin/customers'],
      subtitle: 'Everyone who has ordered, with their history',
    },
    {
      label: 'Team activity',
      group: 'People',
      can: 'orders',
      icon: 'pulse',
      href: '/admin/team',
      active: ['/admin/team'],
      subtitle: 'Who did what, and how each agent is performing',
    },
    {
      label: 'Fraud checker',
      group: 'Security',
      can: 'orders',
      icon: 'shield',
      href: '/admin/fraud-checker',
      active: ['/admin/fraud-checker'],
      subtitle: 'Courier delivery history for any mobile number',
    },
    {
      label: 'Fraud & security',
      group: 'Security',
      can: 'orders',
      icon: 'lock',
      href: '/admin/security',
      active: ['/admin/security'],
      subtitle: 'Rules that stop fake orders, plus staff access',
    },
    {
      label: 'Block list',
      group: 'Security',
      can: 'orders',
      icon: 'ban',
      href: '/admin/block-list',
      active: ['/admin/block-list'],
      subtitle: 'Phone numbers and IP addresses that cannot order',
    },
    {
      label: 'Settings',
      group: 'System',
      icon: 'gear',
      href: '/admin/settings',
      active: [
        '/admin/settings',
        '/admin/staff',
        '/admin/account',
        '/admin/modules',
        '/admin/search',
      ],
      subtitle: 'Store, delivery, courier, payment and invoice settings',
      children: [
        { label: 'Store settings', can: 'settings', href: '/admin/settings' },
        { label: 'Branding', can: 'settings', href: '/admin/settings/branding' },
        { label: 'SMS', can: 'settings', href: '/admin/settings/sms' },
        { label: 'Payments', can: 'settings', href: '/admin/settings/payments' },
        { label: 'Couriers', can: 'settings', href: '/admin/settings/couriers' },
        { label: 'Fraud checker', can: 'settings', href: '/admin/settings/fraud' },
        { label: 'Inbox', can: 'settings', href: '/admin/settings/inbox' },
        { label: 'Pixels & tracking', can: 'marketing', href: '/admin/settings/tracking' },
        { label: 'Staff & permissions', can: 'manage-staff', href: '/admin/staff' },
        { label: 'My account', href: '/admin/account' },
      ],
    },
  ];
}

/** glowy Gate abilities: "<section>", "<section>.manage", "manage-staff" (owner only). */
export function can(user: AdminUser, ability: string): boolean {
  if (user.role === 'owner') return true;
  if (ability === 'manage-staff') return false;
  const [section, level] = ability.split('.') as [AdminSection, string | undefined];
  return level === 'manage' ? canManage(user, section) : canView(user, section);
}

/** Drops entries (and tabs) the admin may not open; an entry with no tabs left disappears. */
export function visibleMenu(menu: MenuItem[], user: AdminUser): MenuItem[] {
  return menu.flatMap((item) => {
    if (item.can && !can(user, item.can)) return [];
    if (!item.children) return [item];
    const kids = item.children.filter((c) => !c.can || can(user, c.can));
    if (!kids.length) return [];
    // e.g. Settings for staff without the settings section: open the first tab they may see
    const href = kids.some((k) => k.href === item.href) ? item.href : kids[0]!.href;
    return [{ ...item, href, children: kids }];
  });
}

const matches = (prefix: string, pathname: string) =>
  prefix === '/admin'
    ? pathname === '/admin'
    : pathname === prefix || pathname.startsWith(`${prefix}/`);

/** Whether a menu item is active for the current path. */
export function isActive(item: Pick<MenuItem, 'active'>, pathname: string): boolean {
  return item.active.some((prefix) => matches(prefix, pathname));
}

/** The one active entry: the longest matching prefix wins (Incomplete orders over Orders). */
export function activeItem<T extends Pick<MenuItem, 'active'>>(
  items: T[],
  pathname: string,
): T | undefined {
  let best: T | undefined;
  let bestLength = -1;
  for (const item of items) {
    for (const prefix of item.active) {
      if (matches(prefix, pathname) && prefix.length > bestLength) {
        best = item;
        bestLength = prefix.length;
      }
    }
  }
  return best;
}

/** The active tab among an entry's children (longest matching path). */
export function activeChild(children: MenuChild[], pathname: string): MenuChild | undefined {
  return activeItem(
    children.map((c) => ({ ...c, active: [c.href.split(/[?#]/)[0]!] })),
    pathname,
  );
}

/** Where an admin lands after signing in (glowy User::adminHomeRoute). */
export function adminHomePath(user: AdminUser): string {
  if (canView(user, 'analytics')) return '/admin';
  const sections: [AdminSection, string][] = [
    ['orders', '/admin/orders'],
    ['pos', '/admin/pos'],
    ['products', '/admin/products'],
    ['inventory', '/admin/inventory'],
    ['customers', '/admin/customers'],
    ['content', '/admin/messages'],
    ['marketing', '/admin/coupons'],
    ['shipping', soon('shipping')],
    ['settings', '/admin/settings'],
  ];
  return sections.find(([section]) => canView(user, section))?.[1] ?? '/admin';
}
