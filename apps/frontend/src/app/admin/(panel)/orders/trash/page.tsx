import { canManage, type TrashedOrderRow } from '@ehans/shared';
import type { Metadata } from 'next';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { TrashPanel } from '@/components/admin/panel/trash-panel';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Order trash' };

/** Order panel → Trash: orders moved to the trash, restorable until deleted forever. */
export default async function OrderTrashPage() {
  const [user, rows] = await Promise.all([
    getCurrentAdmin(),
    adminApi<TrashedOrderRow[]>('/order-panel/trash'),
  ]);
  const manage = canManage(user, 'orders');
  return (
    <>
      {manage ? null : <ReadOnlyNotice />}
      <TrashPanel rows={rows} manage={manage} />
    </>
  );
}
