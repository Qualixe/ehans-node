import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type {
  AdminPasswordInput,
  AdminPermissions,
  AdminProfileInput,
  AdminUser,
  StaffInput,
  StaffMember,
  StaffRole,
  StaffRoleInput,
} from '@ehans/shared';
import { DEFAULT_STAFF_ROLES } from '@ehans/shared';
import { Prisma, UserRole } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { hashToken } from './auth.service.js';
import { hashPassword, verifyPassword } from './password.js';
import { effectivePermissions } from './permissions.js';
import { MAX_IMAGE_BYTES, type UploadedImage, UploadsService } from '../uploads/uploads.service.js';

/** Keeps only granted sections, so the stored map stays small and clean. */
const cleanPermissions = (map: AdminPermissions): AdminPermissions =>
  Object.fromEntries(
    Object.entries(map)
      .filter(([, level]) => level === 'view' || level === 'manage')
      .sort(([a], [b]) => a.localeCompare(b)),
  );

const samePermissions = (a: AdminPermissions, b: AdminPermissions): boolean =>
  JSON.stringify(cleanPermissions(a)) === JSON.stringify(cleanPermissions(b));

/**
 * Settings → Staff & permissions (owner only: add, edit, reset password, sign out, remove staff)
 * and My account (any admin: own name, email, password). Permissions are read from the database
 * on every request, so changes apply at once.
 */
@Injectable()
export class StaffService {
  private readonly logger = new Logger(StaffService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly uploads: UploadsService,
  ) {}

  async list(): Promise<StaffMember[]> {
    const rows = await this.prisma.user.findMany({
      where: { isAdmin: true, role: { not: null } },
      // the owner first, then staff by name
      orderBy: [{ role: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        email: true,
        isAdmin: true,
        role: true,
        permissions: true,
        lastLoginAt: true,
        createdAt: true,
        accessPaused: true,
        totpEnabledAt: true,
        avatar: true,
        staffRole: { select: { id: true, name: true } },
        _count: { select: { sessions: { where: { expiresAt: { gt: new Date() } } } } },
      },
    });
    return rows.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role === UserRole.OWNER ? 'owner' : 'staff',
      permissions: effectivePermissions(u),
      lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
      activeSessions: u._count.sessions,
      createdAt: u.createdAt.toISOString(),
      staffRole: u.role === UserRole.OWNER ? null : u.staffRole,
      accessPaused: u.role === UserRole.OWNER ? false : u.accessPaused,
      twoFactorEnabled: !!u.totpEnabledAt,
      avatar: u.avatar,
    }));
  }

  async get(id: string): Promise<StaffMember> {
    const member = (await this.list()).find((m) => m.id === id);
    if (!member) throw new NotFoundException('Staff member not found');
    return member;
  }

  async create(input: StaffInput, owner: AdminUser): Promise<StaffMember> {
    if (!input.password) {
      throw new BadRequestException(['Set a password for the new staff member.']);
    }
    await this.refuseTakenEmail(input.email);
    const user = await this.prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash: await hashPassword(input.password),
        isAdmin: true,
        role: UserRole.STAFF,
        permissions: cleanPermissions(input.permissions) as Prisma.InputJsonValue,
      },
      select: { id: true },
    });
    this.logger.log('staff member added', { staffId: user.id, ownerId: owner.id });
    return this.get(user.id);
  }

  /** Name, email, permissions; a new password signs the member out everywhere. */
  async update(id: string, input: StaffInput, owner: AdminUser): Promise<StaffMember> {
    const member = await this.staffRow(id);
    await this.refuseTakenEmail(input.email, member.id);
    const role = member.staffRoleId
      ? await this.prisma.staffRole.findUnique({
          where: { id: member.staffRoleId },
          select: { permissions: true },
        })
      : null;
    // hand-picked permissions that differ from the role make the member "custom"
    const keepRole =
      role && samePermissions(role.permissions as AdminPermissions, input.permissions);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: {
          name: input.name,
          email: input.email,
          ...(keepRole ? {} : { staffRoleId: null }),
          permissions: cleanPermissions(input.permissions) as Prisma.InputJsonValue,
          ...(input.password ? { passwordHash: await hashPassword(input.password) } : {}),
        },
      });
      if (input.password) await tx.session.deleteMany({ where: { userId: id } });
    });
    this.logger.log('staff member updated', {
      staffId: id,
      ownerId: owner.id,
      passwordReset: Boolean(input.password),
    });
    return this.get(id);
  }

  /** Ends every session of a staff member (lost phone, left the job). */
  async signOut(id: string, owner: AdminUser): Promise<number> {
    await this.staffRow(id);
    const { count } = await this.prisma.session.deleteMany({ where: { userId: id } });
    this.logger.log('staff signed out', { staffId: id, ownerId: owner.id, sessions: count });
    return count;
  }

  /**
   * Removes a staff account. Their order notes and history keep the name they were written
   * under; orders assigned to them become unassigned.
   */
  async remove(id: string, owner: AdminUser): Promise<void> {
    await this.staffRow(id);
    await this.prisma.user.delete({ where: { id } });
    this.logger.log('staff member removed', { staffId: id, ownerId: owner.id });
  }

  // ---------------------------------------------------------------- roles & access

  /** The roles with their member counts; the defaults are created the first time. */
  async roles(): Promise<StaffRole[]> {
    if ((await this.prisma.staffRole.count()) === 0) {
      await this.prisma.staffRole.createMany({
        data: DEFAULT_STAFF_ROLES.map((r, k) => ({
          name: r.name,
          permissions: cleanPermissions(r.permissions) as Prisma.InputJsonValue,
          sortOrder: k,
        })),
        skipDuplicates: true,
      });
    }
    const rows = await this.prisma.staffRole.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      select: {
        id: true,
        name: true,
        permissions: true,
        _count: { select: { members: { where: { isAdmin: true, role: UserRole.STAFF } } } },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      permissions: cleanPermissions((r.permissions ?? {}) as AdminPermissions),
      members: r._count.members,
    }));
  }

  async createRole(input: StaffRoleInput, owner: AdminUser): Promise<StaffRole[]> {
    await this.refuseTakenRole(input.name);
    const last = await this.prisma.staffRole.aggregate({ _max: { sortOrder: true } });
    const role = await this.prisma.staffRole.create({
      data: {
        name: input.name,
        permissions: cleanPermissions(input.permissions) as Prisma.InputJsonValue,
        sortOrder: (last._max.sortOrder ?? -1) + 1,
      },
      select: { id: true },
    });
    this.logger.log('staff role added', { roleId: role.id, ownerId: owner.id });
    return this.roles();
  }

  /** Renames a role or changes its permissions; every member following it gets the new ones at once. */
  async updateRole(id: string, input: StaffRoleInput, owner: AdminUser): Promise<StaffRole[]> {
    await this.roleRow(id);
    await this.refuseTakenRole(input.name, id);
    const permissions = cleanPermissions(input.permissions) as Prisma.InputJsonValue;
    const [, members] = await this.prisma.$transaction([
      this.prisma.staffRole.update({ where: { id }, data: { name: input.name, permissions } }),
      this.prisma.user.updateMany({
        where: { staffRoleId: id, isAdmin: true, role: UserRole.STAFF },
        data: { permissions },
      }),
    ]);
    this.logger.log('staff role updated', {
      roleId: id,
      ownerId: owner.id,
      members: members.count,
    });
    return this.roles();
  }

  /** Members keep the permissions they had; they just no longer follow a role. */
  async removeRole(id: string, owner: AdminUser): Promise<StaffRole[]> {
    await this.roleRow(id);
    await this.prisma.staffRole.delete({ where: { id } });
    this.logger.log('staff role removed', { roleId: id, ownerId: owner.id });
    return this.roles();
  }

  /** Gives a member a role (and its permissions), or keeps their permissions with no role. */
  async setMemberRole(id: string, roleId: string | null, owner: AdminUser): Promise<StaffMember> {
    await this.staffRow(id);
    if (roleId) {
      const role = await this.roleRow(roleId);
      await this.prisma.user.update({
        where: { id },
        data: { staffRoleId: role.id, permissions: role.permissions as Prisma.InputJsonValue },
      });
    } else {
      await this.prisma.user.update({ where: { id }, data: { staffRoleId: null } });
    }
    this.logger.log('staff role assigned', { staffId: id, roleId, ownerId: owner.id });
    return this.get(id);
  }

  /** Access off = signed out everywhere and can't sign in until it is switched back on. */
  async setAccess(id: string, paused: boolean, owner: AdminUser): Promise<StaffMember> {
    await this.staffRow(id);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id }, data: { accessPaused: paused } }),
      ...(paused ? [this.prisma.session.deleteMany({ where: { userId: id } })] : []),
    ]);
    this.logger.log('staff access changed', { staffId: id, paused, ownerId: owner.id });
    return this.get(id);
  }

  // ---------------------------------------------------------------- my account

  async updateProfile(admin: AdminUser, input: AdminProfileInput): Promise<void> {
    await this.refuseTakenEmail(input.email, admin.id);
    await this.prisma.user.update({
      where: { id: admin.id },
      data: { name: input.name, email: input.email },
    });
    this.logger.log('admin profile updated', { userId: admin.id });
  }

  /** My account photo: stores the new image, then deletes the old file. */
  async setAvatar(
    admin: AdminUser,
    file: UploadedImage | null,
  ): Promise<{ avatar: string | null }> {
    const stored = file ? await this.uploads.storeImage(file, 'avatars', MAX_IMAGE_BYTES) : null;
    const before = await this.prisma.user.findUnique({
      where: { id: admin.id },
      select: { avatar: true },
    });
    try {
      await this.prisma.user.update({
        where: { id: admin.id },
        data: { avatar: stored?.path ?? null },
      });
    } catch (error) {
      await this.uploads.delete(stored?.path);
      throw error;
    }
    await this.uploads.delete(before?.avatar);
    this.logger.log(stored ? 'admin photo changed' : 'admin photo removed', { userId: admin.id });
    return { avatar: stored?.path ?? null };
  }

  /** Needs the current password; signs out every other device (this one stays signed in). */
  async changePassword(admin: AdminUser, input: AdminPasswordInput, token: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: admin.id },
      select: { passwordHash: true },
    });
    if (!user || !(await verifyPassword(input.currentPassword, user.passwordHash))) {
      throw new BadRequestException(['Your current password is not correct.']);
    }
    if (input.currentPassword === input.newPassword) {
      throw new BadRequestException(['Choose a new password different from the current one.']);
    }
    const passwordHash = await hashPassword(input.newPassword);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: admin.id }, data: { passwordHash } }),
      this.prisma.session.deleteMany({
        where: { userId: admin.id, tokenHash: { not: hashToken(token) } },
      }),
    ]);
    this.logger.log('admin password changed', { userId: admin.id });
  }

  // ---------------------------------------------------------------- helpers

  /** A staff account (never the owner: the owner manages themself under My account). */
  private async staffRow(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, isAdmin: true, role: true, staffRoleId: true },
    });
    if (!user?.isAdmin || !user.role) throw new NotFoundException('Staff member not found');
    if (user.role === UserRole.OWNER) {
      throw new ForbiddenException(['The owner account is changed under My account.']);
    }
    return user;
  }

  private async roleRow(id: string) {
    const role = await this.prisma.staffRole.findUnique({
      where: { id },
      select: { id: true, permissions: true },
    });
    if (!role) throw new NotFoundException('Role not found');
    return role;
  }

  private async refuseTakenRole(name: string, exceptId?: string): Promise<void> {
    const other = await this.prisma.staffRole.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
      select: { id: true },
    });
    if (other && other.id !== exceptId) {
      throw new ConflictException(['Another role already has this name.']);
    }
  }

  private async refuseTakenEmail(email: string, exceptId?: string): Promise<void> {
    const other = await this.prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (other && other.id !== exceptId) {
      throw new ConflictException(['Another account already uses this email.']);
    }
  }
}
