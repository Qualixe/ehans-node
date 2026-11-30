import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { LandingModule } from '../landing/landing.module.js';
import { OrdersModule } from '../orders/orders.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { SmsModule } from '../sms/sms.module.js';
import { MarketingController } from './marketing.controller.js';
import { MarketingService } from './marketing.service.js';

/** Growth → Marketing: ad campaigns recorded by the team, SMS campaigns, KPIs. */
@Module({
  imports: [AuthModule, AccountsModule, LandingModule, OrdersModule, SettingsModule, SmsModule],
  controllers: [MarketingController],
  providers: [MarketingService],
})
export class MarketingModule {}
