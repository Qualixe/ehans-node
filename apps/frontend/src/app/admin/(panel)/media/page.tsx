import {
  MEDIA_KIND_FILTERS,
  MEDIA_SIZE_FILTERS,
  MEDIA_SORTS,
  MEDIA_USAGE_FILTERS,
  type MediaPage,
  canManage,
} from '@ehans/shared';
import type { Metadata } from 'next';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { type FilesQuery, MediaLibrary } from '@/components/admin/media-library';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Files' };

const pick = <T extends string>(list: readonly T[], value: unknown, fallback: T): T =>
  list.includes(value as T) ? (value as T) : fallback;

/**
 * Content → Files, laid out like Shopify's Files: view tabs, search + filters, sort, list or
 * grid, a drop zone, bulk delete, and a file details window (alt text, replace, download, links).
 */
export default async function MediaPage({ searchParams }: PageProps<'/admin/media'>) {
  const sp = await searchParams;
  const query: FilesQuery = {
    q: typeof sp.q === 'string' ? sp.q.slice(0, 80) : '',
    kind: pick(MEDIA_KIND_FILTERS, sp.kind, 'all'),
    usage: pick(MEDIA_USAGE_FILTERS, sp.usage, 'all'),
    size: pick(MEDIA_SIZE_FILTERS, sp.size, 'all'),
    sort: pick(MEDIA_SORTS, sp.sort, 'newest'),
    view: sp.view === 'grid' ? 'grid' : 'list',
    page: Math.max(1, Number(sp.page) || 1),
  };
  const params = new URLSearchParams({
    kind: query.kind,
    usage: query.usage,
    size: query.size,
    sort: query.sort,
    page: String(query.page),
    ...(query.q ? { q: query.q } : {}),
  });
  const [user, data] = await Promise.all([
    getCurrentAdmin(),
    adminApi<MediaPage>(`/media?${params.toString()}`),
  ]);
  const manage = canManage(user, 'content');

  return (
    <>
      {manage ? null : <ReadOnlyNotice />}
      <MediaLibrary data={data} query={query} manage={manage} />
    </>
  );
}
