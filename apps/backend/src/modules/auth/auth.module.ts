import { Module } from '@nestjs/common';
import { UploadsModule } from '../uploads/uploads.module.js';
import { AccountController } from './account.controller.js';
import { AdminGuard } from './admin.guard.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { LoginLimiter } from './login-limiter.js';
import { CustomerAuthService } from './customer-auth.service.js';
import { CustomerGuard } from './customer.guard.js';
import {
  AdminAccountController,
  StaffController,
  StaffRolesController,
} from './staff.controller.js';
import { StaffService } from './staff.service.js';

/**
 * Users and sessions: staff (admin sign-in, @AdminOnly()) and storefront customer accounts
 * (/account, CustomerGuard). Other modules use the exported services and guards.
 */
@Module({
  imports: [UploadsModule],
  controllers: [
    AuthController,
    AccountController,
    StaffController,
    StaffRolesController,
    AdminAccountController,
  ],
  providers: [
    AuthService,
    LoginLimiter,
    AdminGuard,
    CustomerAuthService,
    CustomerGuard,
    StaffService,
  ],
  exports: [AuthService, AdminGuard, CustomerAuthService, CustomerGuard, StaffService],
})
export class AuthModule {}
