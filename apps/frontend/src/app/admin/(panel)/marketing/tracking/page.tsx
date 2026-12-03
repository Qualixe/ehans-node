import { redirect } from 'next/navigation';

/** Moved: pixels live under Settings now (old bookmarks keep working). */
export default function OldTrackingPage(): never {
  redirect('/admin/settings/tracking');
}
