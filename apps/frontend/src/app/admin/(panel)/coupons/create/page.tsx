import { canManage } from '@ehans/shared';
import type { Metadata } from 'next';
import { CouponForm } from '@/components/admin/coupon-form';
import { ReadOnlyNotice } from '@/components/admin/feedback';
import { PageHeader } from '@/components/admin/ui';
import { getCurrentAdmin } from '@/lib/admin/session';
import { saveCoupon } from '../actions';

export const metadata: Metadata = { title: 'Create coupon' };

export default async function CreateCouponPage() {
  const user = await getCurrentAdmin();
  const readOnly = !canManage(user, 'marketing');
  return (
    <>
      {readOnly ? <ReadOnlyNotice /> : null}
      <PageHeader title="Create coupon" />
      <CouponForm coupon={null} action={saveCoupon.bind(null, null)} readOnly={readOnly} />
    </>
  );
}
