import { ADMIN_SECTION_INFO, ADMIN_SECTIONS } from '@ehans/shared';
import type { Metadata } from 'next';
import { PasswordForm, ProfileForm } from '@/components/admin/account-forms';
import { ProfilePhotoCard } from '@/components/admin/profile-photo-card';
import { TwoStepCard } from '@/components/admin/two-step-card';
import { PageHeader } from '@/components/admin/ui';
import { getCurrentAdmin } from '@/lib/admin/session';
import { changePassword, removeAvatar, saveProfile, uploadAvatar } from './actions';

export const metadata: Metadata = { title: 'My account' };

/** Settings → My account: every admin's own details, password and access. */
export default async function MyAccountPage() {
  const user = await getCurrentAdmin();
  const granted = ADMIN_SECTIONS.filter((s) => user.permissions[s]);
  return (
    <>
      <PageHeader title="My account" description="Your sign-in details and what you can access." />
      <div className="grid gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-7">
          <ProfilePhotoCard
            name={user.name}
            avatar={user.avatar ?? null}
            upload={uploadAvatar}
            remove={removeAvatar}
          />
          <ProfileForm user={user} action={saveProfile} />
          <PasswordForm action={changePassword} />
          {/* turning it off while the store requires it is refused by the API with a message */}
          <TwoStepCard enabled={!!user.twoFactorEnabled} required={false} />
        </div>
        <section className="admin-card space-y-3 p-6 xl:col-span-5 xl:self-start">
          <h2 className="font-bold text-fg">Your access</h2>
          {user.role === 'owner' ? (
            <p className="text-sm text-slate-300">
              You are the <strong className="text-amber-400">store owner</strong>: every section,
              plus staff accounts and permissions.
            </p>
          ) : granted.length ? (
            <ul className="space-y-1.5 text-sm">
              {granted.map((s) => (
                <li key={s} className="flex justify-between gap-3">
                  <span className="text-slate-300">{ADMIN_SECTION_INFO[s].label}</span>
                  <span
                    className={
                      user.permissions[s] === 'manage' ? 'text-blue-300' : 'text-slate-500'
                    }
                  >
                    {user.permissions[s] === 'manage' ? 'Manage' : 'View only'}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-400">No sections yet. Ask the store owner.</p>
          )}
        </section>
      </div>
    </>
  );
}
