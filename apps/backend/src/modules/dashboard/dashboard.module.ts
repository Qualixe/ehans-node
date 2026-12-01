import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { OrdersModule } from '../orders/orders.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { ContentModule } from '../content/content.module.js';
import { DashboardController } from './dashboard.controller.js';
import { DashboardService } from './dashboard.service.js';
import { InboxModule } from '../inbox/inbox.module.js';

@Module({
  imports: [AuthModule, OrdersModule, CatalogModule, SettingsModule, ContentModule, InboxModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
