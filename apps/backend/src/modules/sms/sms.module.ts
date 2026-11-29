import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { SmsController } from './sms.controller.js';
import { SmsService } from './sms.service.js';

/** Customer SMS through BulkSMSBD: order messages, manual messages, test, log. */
@Module({
  imports: [AuthModule, SettingsModule],
  controllers: [SmsController],
  providers: [SmsService],
  exports: [SmsService],
})
export class SmsModule {}
