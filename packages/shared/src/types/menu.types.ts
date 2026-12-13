/**
 * Content → Menu (app_settings key `menu`, public `GET /store/menu`): the store header's links,
 * the "All Categories" menu (desktop and the phone menu) and the search box texts.
 */

export interface MenuLink {
  label: string;
  /** a store page (/collections/…) or https://… */
  href: string;
  /** small picture (category menu tiles, search panel); null = none */
  image?: string | null;
}

export interface MenuGroup {
  title: string;
  href: string;
  /** the group's picture: its tab in the menu and the big picture on the right */
  image: string | null;
  /** its sub-categories */
  links: MenuLink[];
}

export interface StoreMenu {
  /** the links after "All Categories" in the header */
  headerLinks: MenuLink[];
  /** "All Categories" (desktop) and the phone menu */
  groups: MenuGroup[];
  /** texts the header search box cycles through ("Search For Kitchen Tools") */
  searchHints: string[];
  /** the search panel's "Popular searches" */
  popularSearches: string[];
  /** the search panel's "Shop by category" tiles */
  searchCategories: MenuLink[];
}

export const MENU_LIMITS = {
  headerLinks: 8,
  groups: 16,
  links: 24,
  searchHints: 6,
  popularSearches: 12,
  searchCategories: 8,
  /** a link label, group title or search text */
  label: 60,
} as const;

/** The launch menu (copied from the live ehansmart.com theme menus, 2026-11-22). */
export const DEFAULT_STORE_MENU: StoreMenu = {
  headerLinks: [
    { label: 'Baby Care', href: '/collections/baby-care' },
    { label: 'Women’s Essentials', href: '/collections/women-s-essentials' },
    { label: 'Home & Kitchen', href: '/collections/home-kitchen' },
    { label: 'Garden & Outdoor', href: '/collections/garden-outdoor' },
  ],
  groups: [
    {
      title: 'Beauty & Personal Care',
      href: '/collections/beauty-personal-care',
      image: '/assets/live/collections/beauty-personal-care.webp',
      links: [
        {
          label: 'Beauty Tools',
          href: '/collections/beauty-tools',
          image: '/assets/live/collections/beauty-tools.webp',
        },
        {
          label: 'Personal Care',
          href: '/collections/personal-care',
          image: '/assets/live/collections/personal-care.webp',
        },
        {
          label: 'Hair Accessories',
          href: '/collections/hair-accessories',
          image: '/assets/live/collections/hair-accessories.webp',
        },
        {
          label: 'Health & Wellness',
          href: '/collections/health-wellness',
          image: '/assets/live/collections/health-wellness.webp',
        },
      ],
    },
    {
      title: 'Baby & Mother',
      href: '/collections/baby-mother',
      image: '/assets/live/collections/baby-mother.webp',
      links: [
        {
          label: 'Baby & Kids',
          href: '/collections/baby-care',
          image: '/assets/live/collections/baby-care.webp',
        },
        {
          label: 'Baby Safety',
          href: '/collections/baby-safety',
          image: '/assets/live/collections/baby-safety.webp',
        },
        {
          label: "Kids' Fashion",
          href: '/collections/kids-fashion',
          image: '/assets/live/collections/kids-fashion.webp',
        },
        {
          label: 'School Essentials',
          href: '/collections/school-essentials',
          image: '/assets/live/collections/school-essentials.webp',
        },
        {
          label: 'Mother Care',
          href: '/collections/mother-care',
          image: '/assets/live/collections/mother-care.webp',
        },
      ],
    },
    {
      title: 'Home & Living',
      href: '/collections/home-living',
      image: '/assets/live/collections/home-living.webp',
      links: [
        {
          label: 'Home Organization',
          href: '/collections/home-organization',
          image: '/assets/live/collections/home-organization.webp',
        },
        {
          label: 'Home Decor',
          href: '/collections/home-decor',
          image: '/assets/live/collections/home-decor.webp',
        },
        {
          label: 'Home Improvement',
          href: '/collections/home-improvement',
          image: '/assets/live/collections/home-improvement.webp',
        },
        {
          label: 'Cleaning Supplies',
          href: '/collections/cleaning-supplies',
          image: '/assets/live/collections/cleaning-supplies.webp',
        },
        {
          label: 'Bathroom Essentials',
          href: '/collections/bathroom-essentials',
          image: '/assets/live/collections/bathroom-essentials.webp',
        },
      ],
    },
    {
      title: 'Kitchen & Dining',
      href: '/collections/kitchen-dining',
      image: '/assets/live/collections/kitchen-dining.webp',
      links: [
        {
          label: 'Kitchen Tools',
          href: '/collections/kitchen-tools',
          image: '/assets/live/collections/kitchen-tools.webp',
        },
        {
          label: 'Kitchen Cleaning',
          href: '/collections/kitchen-cleaning',
          image: '/assets/live/collections/kitchen-cleaning.webp',
        },
        {
          label: 'Kitchen Safety',
          href: '/collections/kitchen-safety',
          image: '/assets/live/collections/kitchen-safety.webp',
        },
      ],
    },
    {
      title: 'Fashion & Accessories',
      href: '/collections/fashion-accessories',
      image: '/assets/live/collections/fashion-accessories.webp',
      links: [
        {
          label: 'Women’s Essentials',
          href: '/collections/women-s-essentials',
          image: '/assets/live/collections/women-s-essentials.webp',
        },
        {
          label: 'Man’s Essentials',
          href: '/collections/man-s-essentials',
          image: '/assets/live/collections/man-s-essentials.webp',
        },
        {
          label: 'Fashion',
          href: '/collections/fashion',
          image: '/assets/live/collections/fashion.webp',
        },
        {
          label: 'Jewelry',
          href: '/collections/jewelry',
          image: '/assets/live/collections/jewelry.webp',
        },
        {
          label: 'Travel Accessories',
          href: '/collections/travel-accessories',
          image: '/assets/live/collections/travel-accessories.webp',
        },
      ],
    },
    {
      title: 'Lifestyle & Outdoor',
      href: '/collections/lifestyle-outdoor',
      image: '/assets/live/collections/lifestyle-outdoor.webp',
      links: [
        {
          label: 'Lifestyle',
          href: '/collections/lifestyle',
          image: '/assets/live/collections/lifestyle.webp',
        },
        {
          label: 'Garden & Outdoor',
          href: '/collections/garden-outdoor',
          image: '/assets/live/collections/garden-outdoor.webp',
        },
        {
          label: 'Pet Accessories',
          href: '/collections/pet-accessories',
          image: '/assets/live/collections/pet-accessories.webp',
        },
      ],
    },
    {
      title: 'Tools & Hardware',
      href: '/collections/tools-hardware',
      image: '/assets/live/collections/tools-hardware.webp',
      links: [],
    },
  ],
  searchHints: [
    'Search For Kitchen Tools',
    'Search For Home Decoration',
    'Search For Baby Product',
  ],
  popularSearches: ['apron', 'hair clip', 'fridge', 'baby safety', 'kitchen', 'face mask'],
  searchCategories: [
    {
      label: 'Baby & Kids',
      href: '/collections/baby-care',
      image: '/assets/live/collections/baby-care.webp',
    },
    {
      label: 'Women’s Essentials',
      href: '/collections/women-s-essentials',
      image: '/assets/live/collections/women-s-essentials.webp',
    },
    {
      label: 'Man’s Essentials',
      href: '/collections/man-s-essentials',
      image: '/assets/live/collections/man-s-essentials.webp',
    },
  ],
};
