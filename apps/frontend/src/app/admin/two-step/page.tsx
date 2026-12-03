import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { TwoStepCard } from '@/components/admin/two-step-card';
import { signOut } from '@/lib/admin/actions';
import { adminHomePath } from '@/lib/admin/menu';
import { getCurrentAdmin } from '@/lib/admin/session';

export const metadata: Metadata = { title: 'Set up two-step login' };

/** Shown instead of the panel while Fraud & security requires two-step login and it isn't set up. */
async function Setup() {
  const user = await getCurrentAdmin();
  if (!user.twoFactorSetupNeeded) redirect(adminHomePath(user));
  return (
    <>
      <p className="mb-4 text-sm text-slate-400">
        Hi {user.name}. The store now asks staff to use two-step login. Set it up once to open the
        admin.
      </p>
      <TwoStepCard enabled={false} required onDone={adminHomePath(user)} />
    </>
  );
}

export default function TwoStepSetupPage() {
  return (
    <main className="mx-auto max-w-xl px-4 py-12">
      <h1 className="mb-2 text-2xl font-bold text-fg">Set up two-step login</h1>
      <Suspense fallback={<p className="text-sm text-slate-400">Loading…</p>}>
        <Setup />
      </Suspense>
      <form action={signOut} className="mt-6">
        <button type="submit" className="admin-link text-sm">
          Sign out
        </button>
      </form>
    </main>
  );
}
