/** Content → Files (Shopify-style media library): uploaded images and videos. */

export type MediaKind = 'image' | 'video';
export const MEDIA_KIND_FILTERS = ['all', 'image', 'video'] as const;
export type MediaKindFilter = (typeof MEDIA_KIND_FILTERS)[number];
export const MEDIA_USAGE_FILTERS = ['all', 'used', 'unused'] as const;
export type MediaUsageFilter = (typeof MEDIA_USAGE_FILTERS)[number];
export const MEDIA_SORTS = [
  'newest',
  'oldest',
  'name',
  'name_desc',
  'largest',
  'smallest',
] as const;
export type MediaSort = (typeof MEDIA_SORTS)[number];
/** File size filter: under 1 MB, 1–10 MB, over 10 MB. */
export const MEDIA_SIZE_FILTERS = ['all', 'small', 'medium', 'large'] as const;
export type MediaSizeFilter = (typeof MEDIA_SIZE_FILTERS)[number];

/** Library uploads: images up to 4 MB (JPG/PNG/WebP), videos up to 40 MB (MP4/WebM). */
export const MEDIA_MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const MEDIA_MAX_VIDEO_BYTES = 40 * 1024 * 1024;
export const MEDIA_UPLOAD_MAX_FILES = 20;

/** Where a file is used ("Product: Mouse trap · image"), with the admin page to open. */
export interface MediaUse {
  label: string;
  href: string | null;
}

export interface MediaFileRow {
  id: string;
  path: string;
  kind: MediaKind;
  name: string;
  alt: string | null;
  bytes: number;
  width: number | null;
  height: number | null;
  createdAt: string;
  uses: MediaUse[];
}

export interface MediaPage {
  items: MediaFileRow[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  stats: { files: number; images: number; videos: number; bytes: number; unused: number };
}

/** Human file size: 834 KB, 12.4 MB. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}
