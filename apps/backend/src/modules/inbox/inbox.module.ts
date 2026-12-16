import { PushModule } from '../push/push.module.js';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { OrdersModule } from '../orders/orders.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { InboxController, MetaWebhookController } from './inbox.controller.js';
import { InboxService } from './inbox.service.js';

/** Inbox: Messenger, Instagram and WhatsApp messages in one place (Meta webhook + Graph API). */
@Module({
  imports: [AuthModule, SettingsModule, OrdersModule, PushModule],
  controllers: [MetaWebhookController, InboxController],
  providers: [InboxService],
  exports: [InboxService],
})
export class InboxModule {}
