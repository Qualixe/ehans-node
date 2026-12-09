import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { EmailController } from './email.controller.js';
import { EmailService } from './email.service.js';

/** Notification emails to the team through the store's own mailbox (SMTP, Settings → Email). */
@Module({
  imports: [AuthModule, SettingsModule],
  controllers: [EmailController],
  providers: [EmailService],
  exports: [EmailService],
})
export class EmailModule {}
