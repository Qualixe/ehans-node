import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { PushController } from './push.controller.js';
import { PushService } from './push.service.js';

/** Push notifications to the admin app (Firebase Cloud Messaging). */
@Module({
  imports: [AuthModule, SettingsModule],
  controllers: [PushController],
  providers: [PushService],
  exports: [PushService],
})
export class PushModule {}
