import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CouponsAdminController } from './coupons-admin.controller.js';
import { CouponsService } from './coupons.service.js';

/** Discount coupons: admin screens (Marketing → Coupons) and the checkout rules. */
@Module({
  imports: [AuthModule],
  controllers: [CouponsAdminController],
  providers: [CouponsService],
  exports: [CouponsService],
})
export class CouponsModule {}
