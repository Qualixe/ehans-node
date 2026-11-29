import { type AdminCoupon, canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CouponForm } from '@/components/admin/coupon-form';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { PageHeader } from '@/components/admin/ui';
import { ApiError } from '@/lib/api-client';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { saveCoupon } from '../../actions';

export const metadata: Metadata = { title: 'Edit coupon' };

export default async function EditCouponPage({ params }: PageProps<'/admin/coupons/[id]/edit'>) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [user, coupon] = await Promise.all([
    getCurrentAdmin(),
    adminApi<AdminCoupon>(`/coupons/${id}`).catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }),
  ]);
  if (!coupon) notFound();
  const readOnly = !canManage(user, 'marketing');
  return (
    <>
      {readOnly ? <ReadOnlyNotice /> : null}
      <PageHeader title={coupon.code} description={coupon.description ?? undefined} />
      <CouponForm coupon={coupon} action={saveCoupon.bind(null, coupon.id)} readOnly={readOnly} />
    </>
  );
}
