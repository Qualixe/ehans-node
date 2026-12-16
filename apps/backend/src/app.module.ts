import { type MiddlewareConsumer, Module, type NestModule, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { RequestContextMiddleware } from './common/middleware/request-context.middleware.js';
import { validateEnv } from './config/env.schema.js';
import { HealthModule } from './health/health.module.js';
import { AccountsModule } from './modules/accounts/accounts.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { ContentModule } from './modules/content/content.module.js';
import { LandingModule } from './modules/landing/landing.module.js';
import { MarketingModule } from './modules/marketing/marketing.module.js';
import { CatalogModule } from './modules/catalog/catalog.module.js';
import { CouponsModule } from './modules/coupons/coupons.module.js';
import { DashboardModule } from './modules/dashboard/dashboard.module.js';
import { OrdersModule } from './modules/orders/orders.module.js';
import { SettingsModule } from './modules/settings/settings.module.js';
import { PaymentsModule } from './modules/payments/payments.module.js';
import { InboxModule } from './modules/inbox/inbox.module.js';
import { SmsModule } from './modules/sms/sms.module.js';
import { EmailModule } from './modules/email/email.module.js';
import { PushModule } from './modules/push/push.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({
  imports: [
    // Env files are loaded by main.ts (local dev only); ConfigModule validates and serves them.
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      ignoreEnvFile: true,
      validate: validateEnv,
    }),
    PrismaModule,
    HealthModule,
    // Feature modules (src/modules/*)
    CatalogModule,
    AuthModule,
    OrdersModule,
    DashboardModule,
    CouponsModule,
    SettingsModule,
    PaymentsModule,
    InboxModule,
    AccountsModule,
    LandingModule,
    MarketingModule,
    ContentModule,
    SmsModule,
    EmailModule,
    PushModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({
        whitelist: true, // strip properties without validation decorators
        forbidNonWhitelisted: true, // ...and reject requests that send them
        transform: true, // turn payloads into DTO class instances
        transformOptions: { enableImplicitConversion: false },
      }),
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestContextMiddleware).forRoutes('*path');
  }
}
