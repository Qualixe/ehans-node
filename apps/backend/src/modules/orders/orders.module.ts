import { Module } from '@nestjs/common';
import { PushModule } from '../push/push.module.js';
import { SmsModule } from '../sms/sms.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { AccountsModule } from '../accounts/accounts.module.js';
import { CouponsModule } from '../coupons/coupons.module.js';
import { LandingModule } from '../landing/landing.module.js';
import { CouriersModule } from '../couriers/couriers.module.js';
import { FraudModule } from '../fraud/fraud.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { AccountOrdersController } from './account-orders.controller.js';
import { AccountOrdersService } from './account-orders.service.js';
import { CheckoutController } from './checkout.controller.js';
import { CheckoutOtpService } from './checkout-otp.service.js';
import { CourierWebhookController } from './courier-webhook.controller.js';
import { CourierWebhookService } from './courier-webhook.service.js';
import { CheckoutService } from './checkout.service.js';
import { CustomersAdminController } from './customers-admin.controller.js';
import { CustomersAdminService } from './customers-admin.service.js';
import { LegacyCustomersController } from './legacy-customers.controller.js';
import { LegacyCustomersService } from './legacy-customers.service.js';
import { OrderAudienceService } from './order-audience.service.js';
import { OrderStatsService } from './order-stats.service.js';
import { IncompleteAdminController } from './incomplete-admin.controller.js';
import { IncompleteService } from './incomplete.service.js';
import { OpsController } from './ops.controller.js';
import { OpsService } from './ops.service.js';
import { OrderCourierService } from './order-courier.service.js';
import { OrderPanelController } from './order-panel.controller.js';
import { MetaPurchaseEvents } from './meta-purchase-events.js';
import { OrderPanelService } from './order-panel.service.js';
import { OrderTrashService } from './order-trash.service.js';
import { OrderPresenceService } from './order-presence.service.js';
import { OrdersAdminController } from './orders-admin.controller.js';
import { OrdersAdminService } from './orders-admin.service.js';
import { PosAdminController } from './pos-admin.controller.js';
import { PosAdminService } from './pos-admin.service.js';
import { LandingStatsController } from './landing-stats.controller.js';
import { CashFlowController, ProfitLossController } from './profit-loss.controller.js';
import { PostOfferSettingsController } from './post-offer-settings.controller.js';
import { ReportsController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';
import { PaymentsModule } from '../payments/payments.module.js';
import { OrderPaymentsController } from './order-payments.controller.js';
import { OrderPaymentsService } from './order-payments.service.js';

/**
 * Orders (glowy's order model): storefront checkout (buy now + cart, cash on delivery), the admin
 * order screens (list, detail, status with stock moves, notes, bulk), customers (grouped by phone) and the dashboard figures.
 * POS (in-store and phone sales). Couriers come next.
 */
@Module({
  imports: [
    AuthModule,
    SmsModule,
    PushModule,
    PaymentsModule,
    CatalogModule,
    FraudModule,
    CouriersModule,
    SettingsModule,
    CouponsModule,
    AccountsModule,
    LandingModule,
  ],
  controllers: [
    CourierWebhookController,
    CheckoutController,
    OrderPaymentsController,
    AccountOrdersController,
    OrdersAdminController,
    OrderPanelController,
    IncompleteAdminController,
    OpsController,
    CustomersAdminController,
    LegacyCustomersController,
    PosAdminController,
    ReportsController,
    ProfitLossController,
    CashFlowController,
    LandingStatsController,
    PostOfferSettingsController,
  ],
  providers: [
    OrderAudienceService,
    OrderPaymentsService,
    OrderStatsService,
    CheckoutService,
    CheckoutOtpService,
    CourierWebhookService,
    OrdersAdminService,
    OrderPanelService,
    LegacyCustomersService,
    OrderTrashService,
    MetaPurchaseEvents,
    OrderPresenceService,
    OrderCourierService,
    IncompleteService,
    OpsService,
    CustomersAdminService,
    PosAdminService,
    AccountOrdersService,
    ReportsService,
  ],
  exports: [OrderAudienceService, OrderStatsService],
})
export class OrdersModule {}
