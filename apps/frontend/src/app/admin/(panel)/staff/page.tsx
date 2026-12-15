import { ADMIN_SECTION_INFO, ADMIN_SECTIONS, type StaffMember } from '@ehans/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { DeleteButton } from '@/components/admin/feedback';
import { AdminIcon } from '@/components/admin/icon';
import { ResendInvite } from '@/components/admin/resend-invite';
import { PageHeader } from '@/components/admin/ui';
import { timeAgo } from '@/lib/admin/format';
import { adminApi, getCurrentAdmin } from '@/lib/admin/session';
import { removeStaff, resetTwoStep, signOutStaff } from './actions';
import { OwnerOnly } from './owner-only';

export const metadata: Metadata = { title: 'Staff & permissions' };

function Access({ member }: { member: StaffMember }) {
  if (member.role === 'owner') return <span className="text-slate-300">Everything</span>;
  const granted = ADMIN_SECTIONS.filter((s) => member.permissions[s]);
  if (!granted.length) return <span className="text-slate-500">No sections</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {granted.map((s) => (
        <span
          key={s}
          className={`rounded-full px-2 py-0.5 text-xs ring-1 ${member.permissions[s] === 'manage' ? 'bg-blue-500/10 text-blue-300 ring-blue-500/30' : 'text-slate-400 ring-ink-600'}`}
          title={member.permissions[s] === 'manage' ? 'Manage' : 'View only'}
        >
          {ADMIN_SECTION_INFO[s].label}
          {member.permissions[s] === 'view' ? ' · view' : ''}
        </span>
      ))}
    </div>
  );
}

/** Settings → Staff & permissions (owner only). */
export default async function StaffPage() {
  const user = await getCurrentAdmin();
  if (user.role !== 'owner') return <OwnerOnly />;
  const staff = await adminApi<StaffMember[]>('/staff');

  return (
    <>
      <PageHeader
        title="Staff & permissions"
        description="Who can sign in to the admin, and which sections each person can see or change."
      >
        <Link href="/admin/staff/roles" className="admin-btn-secondary">
          Roles &amp; access
        </Link>
        <Link href="/admin/staff/create" className="admin-btn-primary">
          <AdminIcon name="plus" className="size-4" /> Add staff member
        </Link>
      </PageHeader>

      <div className="admin-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Access</th>
                <th>Last sign-in</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {staff.map((m) => (
                <tr key={m.id}>
                  <td>
                    <p className="font-semibold text-fg">
                      {m.name}
                      {m.id === user.id ? (
                        <span className="ml-1 text-xs text-slate-500">(you)</span>
                      ) : null}
                    </p>
                    <p className="text-xs text-slate-500">{m.email}</p>
                    <p className="mt-1 text-xs">
                      {m.role === 'owner' ? (
                        <span className="text-amber-400">Owner</span>
                      ) : (
                        <span className="text-slate-400">Staff</span>
                      )}
                      {m.invitePending ? (
                        <span className="ml-2 rounded-full bg-amber-500/15 px-2 py-0.5 text-amber-400">
                          {m.inviteExpiresAt && new Date(m.inviteExpiresAt) < new Date()
                            ? 'Invite expired'
                            : 'Invite sent · password not set'}
                        </span>
                      ) : null}
                    </p>
                  </td>
                  <td className="max-w-md">
                    <Access member={m} />
                  </td>
                  <td className="text-sm text-slate-400">
                    {m.lastLoginAt ? timeAgo(m.lastLoginAt) : 'Never'}
                    {m.activeSessions ? (
                      <p className="text-xs text-emerald-400">
                        Signed in on {m.activeSessions}{' '}
                        {m.activeSessions === 1 ? 'device' : 'devices'}
                      </p>
                    ) : null}
                  </td>
                  <td>
                    {m.role === 'owner' ? (
                      <div className="flex justify-end">
                        <Link href="/admin/account" className="admin-btn-secondary text-xs">
                          My account
                        </Link>
                      </div>
                    ) : (
                      <div className="flex items-center justify-end gap-1">
                        {m.invitePending ? (
                          <ResendInvite
                            id={m.id}
                            expired={
                              !!m.inviteExpiresAt && new Date(m.inviteExpiresAt) < new Date()
                            }
                          />
                        ) : null}
                        {m.twoFactorEnabled ? (
                          <form action={resetTwoStep.bind(null, m.id)}>
                            <button
                              type="submit"
                              className="rounded-lg px-2.5 py-1 text-xs font-medium text-slate-300 ring-1 ring-ink-600 hover:bg-ink-700"
                              title="Lost phone: turn their two-step login off"
                            >
                              Reset two-step
                            </button>
                          </form>
                        ) : null}
                        {m.activeSessions ? (
                          <form action={signOutStaff.bind(null, m.id)}>
                            <button
                              type="submit"
                              className="rounded-lg px-2.5 py-1 text-xs font-medium text-slate-300 ring-1 ring-ink-600 hover:bg-ink-700"
                            >
                              Sign out
                            </button>
                          </form>
                        ) : null}
                        <Link
                          href={`/admin/staff/${m.id}/edit`}
                          className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-ink-700 hover:text-fg"
                          title="Edit"
                        >
                          <AdminIcon name="edit" className="size-4" />
                        </Link>
                        <DeleteButton
                          action={removeStaff.bind(null, m.id)}
                          iconOnly
                          label="Remove"
                          confirm={`Remove ${m.name}? They can no longer sign in. Their notes and order history stay.`}
                        />
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {staff.length === 1 ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-slate-500">
                    No staff yet. Add the people who confirm orders, pack parcels or manage
                    products.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
