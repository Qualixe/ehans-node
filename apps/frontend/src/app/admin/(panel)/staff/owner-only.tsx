import { PageHeader } from '@/components/admin/ui';

/** Shown to staff who open an owner-only screen (glowy's manage-staff gate). */
export function OwnerOnly() {
  return (
    <>
      <PageHeader title="Staff & permissions" />
      <div className="admin-card p-8 text-center text-sm text-slate-400">
        Only the store owner can manage staff accounts and permissions.
      </div>
    </>
  );
}
