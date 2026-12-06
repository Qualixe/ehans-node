import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CouriersModule } from '../couriers/couriers.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { FraudKeyController } from './fraud-key.controller.js';
import { FraudService } from './fraud.service.js';

/** BD Courier fraud check (customer delivery history per phone), used by the admin orders. */
@Module({
  imports: [AuthModule, SettingsModule, CouriersModule],
  controllers: [FraudKeyController],
  providers: [FraudService],
  exports: [FraudService],
})
export class FraudModule {}
