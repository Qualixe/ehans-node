import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CouponsAdminController } from './coupons-admin.controller.js';
import { CouponsService } from './coupons.service.js';
import { DeliveryOffersController } from './delivery-offers.controller.js';
import { DeliveryOffersService } from './delivery-offers.service.js';

/** Coupons and delivery offers: admin screens (Marketing → Discounts) and the checkout rules. */
@Module({
  imports: [AuthModule],
  controllers: [CouponsAdminController, DeliveryOffersController],
  providers: [CouponsService, DeliveryOffersService],
  exports: [CouponsService, DeliveryOffersService],
})
export class CouponsModule {}
