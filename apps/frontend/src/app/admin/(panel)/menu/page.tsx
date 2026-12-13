import { type AdminCategoryTree, type StoreMenu, canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { MenuForm } from '@/components/admin/menu-form';
import { PageHeader } from '@/components/admin/ui';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Menu' };

/** Content → Menu: header links, "All Categories" (and the phone menu), the search box. */
export default async function MenuPage() {
  const [user, menu, tree] = await Promise.all([
    getCurrentAdmin(),
    adminApi<StoreMenu>('/store-menu'),
    adminApi<AdminCategoryTree>('/categories'),
  ]);
  const collections = tree.flatMap((c) => [
    { slug: c.slug, name: c.name },
    ...c.children.map((ch) => ({ slug: ch.slug, name: `${c.name} › ${ch.name}` })),
  ]);
  const readOnly = !canManage(user, 'content');
  return (
    <>
      {readOnly ? <ReadOnlyNotice /> : null}
      <PageHeader
        title="Menu"
        description="The header links, the “All Categories” menu (also the phone menu) and the search box."
      />
      <MenuForm initial={menu} collections={collections} readOnly={readOnly} />
    </>
  );
}
