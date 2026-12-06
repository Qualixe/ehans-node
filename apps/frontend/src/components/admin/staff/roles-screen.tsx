'use client';

import {
  ADMIN_SECTION_INFO,
  ADMIN_SECTIONS,
  type AccessLevel,
  type AdminPermissions,
  type AdminSection,
  type StaffMember,
  type StaffRole,
} from '@ehans/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import {
  addRole,
  deleteRole,
  saveRole,
  setMemberAccess,
  setMemberRole,
} from '@/app/admin/(panel)/staff/roles/actions';
import { Icon } from '../demo-icon';
import { Avatar, Modal, ToastProvider, useToast } from '../panel/panel-ui';

const GROUPS: [string, AdminSection[]][] = [
  ['Sales', ['analytics', 'orders', 'pos', 'customers']],
  ['Catalog', ['products', 'inventory']],
  ['Growth', ['content', 'marketing']],
  ['Back office', ['shipping', 'accounts', 'settings']],
];

const opens = (p: AdminPermissions) => ADMIN_SECTIONS.filter((s) => p[s]).length;

export function RolesScreen(props: { roles: StaffRole[]; staff: StaffMember[]; meId: string }) {
  return (
    <ToastProvider>
      <Screen {...props} />
    </ToastProvider>
  );
}

function Screen({
  roles: initialRoles,
  staff,
  meId,
}: {
  roles: StaffRole[];
  staff: StaffMember[];
  meId: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [roles, setRoles] = useState(initialRoles);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<{ id: string | null; name: string } | null>(null);

  const act = <T,>(
    fn: () => Promise<{ ok: true; data: T } | { ok: false; error: string }>,
    done: (data: T) => void,
  ) => {
    setError(null);
    start(async () => {
      const r = await fn();
      if (!r.ok) return setError(r.error);
      done(r.data);
      router.refresh();
    });
  };

  const setLevel = (role: StaffRole, section: AdminSection, level: AccessLevel | '') => {
    const permissions: AdminPermissions = { ...role.permissions };
    if (level) permissions[section] = level;
    else delete permissions[section];
    act(
      () => saveRole(role.id, { name: role.name, permissions }),
      (data) => {
        setRoles(data);
        toast(
          role.members
            ? `${role.name} updated for ${role.members} member${role.members === 1 ? '' : 's'}`
            : `${role.name} updated`,
        );
      },
    );
  };

  const members = staff.filter((m) => m.role === 'staff');

  return (
    <>
      {error ? (
        <div
          className="cust-hint"
          role="alert"
          style={{ background: 'var(--bad-soft)', color: 'var(--bad)', marginBottom: 12 }}
        >
          <Icon name="alert" />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="card lb">
        <div className="lb-h">
          <div>
            <h3>Team members</h3>
            <div className="small muted">
              Pick a role for each person. The role decides which pages they can open.
            </div>
          </div>
          <Link className="btn primary" href="/admin/staff/create">
            <Icon name="plus" />
            Add member
          </Link>
        </div>
        <div className="tbl-wrap">
          <table className="lb-t">
            <thead>
              <tr>
                <th>Member</th>
                <th>Role</th>
                <th>Can open</th>
                <th className="n">Access</th>
              </tr>
            </thead>
            <tbody>
              {staff.map((m) => (
                <tr key={m.id} style={{ cursor: 'default' }}>
                  <td>
                    <div className="lb-ag">
                      <Avatar name={m.name} src={m.avatar} size={36} />
                      <div>
                        <b>
                          {m.name}
                          {m.id === meId ? <span className="small muted"> (you)</span> : null}
                        </b>
                        <span>{m.email}</span>
                      </div>
                    </div>
                  </td>
                  <td>
                    {m.role === 'owner' ? (
                      <span className="pill t-confirmed">Owner</span>
                    ) : (
                      <select
                        className="inp"
                        style={{ width: 'auto' }}
                        disabled={pending}
                        value={m.staffRole?.id ?? ''}
                        aria-label={`${m.name} role`}
                        onChange={(e) =>
                          act(
                            () => setMemberRole(m.id, e.target.value || null),
                            (r) =>
                              toast(
                                r.staffRole
                                  ? `${m.name} is now ${r.staffRole.name}`
                                  : `${m.name} keeps their own permissions`,
                              ),
                          )
                        }
                      >
                        <option value="">Custom</option>
                        {roles.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </td>
                  <td className="small muted">
                    {m.role === 'owner'
                      ? 'Every page'
                      : `${opens(m.permissions)} of ${ADMIN_SECTIONS.length} sections`}
                    {m.role === 'staff' ? (
                      <>
                        {' · '}
                        <Link className="linkbtn" href={`/admin/staff/${m.id}`}>
                          Edit
                        </Link>
                      </>
                    ) : null}
                  </td>
                  <td className="n">
                    {m.role === 'owner' ? (
                      <span className="small muted">Always</span>
                    ) : (
                      <label className="tg" style={{ justifyContent: 'center' }}>
                        <input
                          type="checkbox"
                          checked={!m.accessPaused}
                          disabled={pending}
                          aria-label={`${m.name} access`}
                          onChange={(e) =>
                            act(
                              () => setMemberAccess(m.id, !e.target.checked),
                              (r) =>
                                toast(
                                  r.accessPaused
                                    ? `${m.name} is signed out and can't sign in`
                                    : `${m.name} can sign in again`,
                                ),
                            )
                          }
                        />
                        <span></span>
                      </label>
                    )}
                  </td>
                </tr>
              ))}
              {members.length ? null : (
                <tr style={{ cursor: 'default' }}>
                  <td colSpan={4} className="small muted">
                    No staff yet. Add a member and pick a role.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card lb">
        <div className="lb-h">
          <div>
            <h3>Page access by role</h3>
            <div className="small muted">
              View = can open the page; Manage = can also change things. Owner always sees
              everything. Changes apply at once to everyone with that role.
            </div>
          </div>
          <button
            type="button"
            className="btn"
            disabled={pending}
            onClick={() => setEdit({ id: null, name: '' })}
          >
            <Icon name="plus" />
            Add role
          </button>
        </div>
        <div className="tbl-wrap">
          <table className="lb-t acc-t">
            <thead>
              <tr>
                <th>Page</th>
                <th className="n">Owner</th>
                {roles.map((r) => (
                  <th key={r.id} className="n">
                    <button
                      type="button"
                      className="linkbtn"
                      style={{
                        font: 'inherit',
                        textTransform: 'inherit',
                        letterSpacing: 'inherit',
                      }}
                      title="Rename or remove"
                      onClick={() => setEdit({ id: r.id, name: r.name })}
                    >
                      {r.name}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {GROUPS.map(([group, sections]) => [
                <tr key={group} className="acc-g">
                  <td colSpan={roles.length + 2}>{group}</td>
                </tr>,
                ...sections.map((s) => (
                  <tr key={s} style={{ cursor: 'default' }}>
                    <td>
                      <span className="acc-p">{ADMIN_SECTION_INFO[s].label}</span>
                      <div className="small muted">{ADMIN_SECTION_INFO[s].description}</div>
                    </td>
                    <td className="n">
                      <span className="pill t-confirmed">Manage</span>
                    </td>
                    {roles.map((r) => (
                      <td key={r.id} className="n">
                        <select
                          className="inp"
                          style={{ width: 'auto', padding: '4px 8px', fontSize: 12.5 }}
                          disabled={pending}
                          value={r.permissions[s] ?? ''}
                          aria-label={`${r.name}: ${ADMIN_SECTION_INFO[s].label}`}
                          onChange={(e) => setLevel(r, s, e.target.value as AccessLevel | '')}
                        >
                          <option value="">—</option>
                          <option value="view">View</option>
                          <option value="manage">Manage</option>
                        </select>
                      </td>
                    ))}
                  </tr>
                )),
              ])}
              <tr style={{ cursor: 'default' }}>
                <td>
                  <b>People</b>
                </td>
                <td className="n small muted">Owner</td>
                {roles.map((r) => (
                  <td key={r.id} className="n">
                    <div className="row" style={{ gap: 4, justifyContent: 'center' }}>
                      {members
                        .filter((m) => m.staffRole?.id === r.id)
                        .map((m) => (
                          <span key={m.id} title={m.name}>
                            <Avatar name={m.name} src={m.avatar} size={24} />
                          </span>
                        ))}
                      {r.members ? null : <span className="small muted">—</span>}
                    </div>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      <p className="small muted">
        Staff & permissions still lets you hand-pick sections for one person; they then show as
        Custom here.
      </p>

      {edit ? (
        <Modal
          title={edit.id ? 'Edit role' : 'Add role'}
          subtitle={
            edit.id
              ? 'Removing a role keeps its members’ permissions; they become Custom.'
              : 'Starts with no pages: tick them in the table after.'
          }
          size="sm"
          onClose={() => setEdit(null)}
          footer={
            <>
              {edit.id ? (
                <button
                  type="button"
                  className="btn red"
                  disabled={pending}
                  onClick={() => {
                    const id = edit.id as string;
                    act(
                      () => deleteRole(id),
                      (data) => {
                        setRoles(data);
                        setEdit(null);
                        toast('Role removed');
                      },
                    );
                  }}
                >
                  <Icon name="trash" />
                  Remove
                </button>
              ) : null}
              <span className="grow"></span>
              <button type="button" className="btn" onClick={() => setEdit(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn primary"
                disabled={pending || !edit.name.trim()}
                onClick={() => {
                  const name = edit.name.trim();
                  const role = roles.find((r) => r.id === edit.id);
                  act(
                    () =>
                      role
                        ? saveRole(role.id, { name, permissions: role.permissions })
                        : addRole({ name, permissions: {} }),
                    (data) => {
                      setRoles(data);
                      setEdit(null);
                      toast(role ? 'Role renamed' : 'Role added');
                    },
                  );
                }}
              >
                <Icon name="check" />
                Save
              </button>
            </>
          }
        >
          <>
            <label className="fl">
              Role name
              <input
                className="inp"
                maxLength={40}
                autoFocus
                value={edit.name}
                placeholder="e.g. Packing team"
                onChange={(e) => setEdit({ ...edit, name: e.target.value })}
              />
            </label>
            {error ? <p style={{ color: 'var(--bad)', margin: '8px 0 0' }}>{error}</p> : null}
          </>
        </Modal>
      ) : null}
    </>
  );
}
