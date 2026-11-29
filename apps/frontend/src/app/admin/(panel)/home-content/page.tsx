import { type AdminCategoryTree, type HomeContent, canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { HomeContentForm } from '@/components/admin/home-content-form';
import { PageHeader } from '@/components/admin/ui';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Home page' };

/** Content → Home banners and Featured collections. */
export default async function HomeContentPage() {
  const [user, content, tree] = await Promise.all([
    getCurrentAdmin(),
    adminApi<HomeContent>('/home-content'),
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
        title="Home page"
        description={
          <>
            Hero slides, banners and the featured product grid of the{' '}
            <a href="/" target="_blank" rel="noopener" className="admin-link">
              home page
            </a>
            .
          </>
        }
      />
      <HomeContentForm initial={content} collections={collections} readOnly={readOnly} />
    </>
  );
}
