import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { CourierService } from './courier.service.js';
import { CouriersController } from './couriers.controller.js';

/**
 * Courier merchant APIs (Steadfast, Pathao). Used by the orders module to book parcels; the keys
 * are set in Settings → Couriers (or the server environment).
 */
@Module({
  imports: [AuthModule, SettingsModule],
  controllers: [CouriersController],
  providers: [CourierService],
  exports: [CourierService],
})
export class CouriersModule {}
