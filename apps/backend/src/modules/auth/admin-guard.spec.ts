import { ForbiddenException, UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AdminUser } from '@ehans/shared';
import { AdminGuard, AdminOnly, OwnerOnly } from './admin.guard.js';
import type { AuthService } from './auth.service.js';

class Routes {
  @OwnerOnly()
  staff(): void {}

  @AdminOnly('orders')
  orders(): void {}

  @AdminOnly()
  account(): void {}
}

const owner: AdminUser = {
  id: 'o',
  name: 'Owner',
  email: 'owner@example.com',
  role: 'owner',
  permissions: { orders: 'manage' },
};
const staff: AdminUser = {
  id: 's',
  name: 'Staff',
  email: 'staff@example.com',
  role: 'staff',
  permissions: { orders: 'view' },
};

const run = (admin: AdminUser | null, handler: keyof Routes, method = 'GET') => {
  const guard = new AdminGuard(
    { authenticate: () => Promise.resolve(admin) } as unknown as AuthService,
    new Reflector(),
  );
  const req = { method, headers: { authorization: 'Bearer token' } };
  const context = {
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler: () => Routes.prototype[handler],
    getClass: () => Routes,
  } as unknown as ExecutionContext;
  return guard.canActivate(context);
};

describe('AdminGuard', () => {
  it('lets only the owner through owner-only routes (staff & permissions)', async () => {
    await expect(run(owner, 'staff')).resolves.toBe(true);
    await expect(run(staff, 'staff')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('needs view access to read a section and manage access to change it', async () => {
    await expect(run(staff, 'orders', 'GET')).resolves.toBe(true);
    await expect(run(staff, 'orders', 'PATCH')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(run(owner, 'orders', 'PATCH')).resolves.toBe(true);
  });

  it('lets any signed-in admin use their own account routes', async () => {
    await expect(run(staff, 'account', 'PUT')).resolves.toBe(true);
    await expect(run(null, 'account', 'PUT')).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
