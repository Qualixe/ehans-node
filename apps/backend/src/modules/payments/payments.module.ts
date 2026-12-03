import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { BkashService } from './bkash.service.js';
import { GatewaysService } from './gateways.service.js';
import { PaymentsController } from './payments.controller.js';

/**
 * Online payment gateways (Settings → Payments): bKash Tokenized Checkout. The orders module
 * uses BkashService to take payments for its orders and to check or refund them.
 */
@Module({
  imports: [AuthModule, SettingsModule],
  controllers: [PaymentsController],
  providers: [BkashService, GatewaysService],
  exports: [BkashService, GatewaysService],
})
export class PaymentsModule {}
