import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AccountsController } from './accounts.controller.js';
import { AccountsService } from './accounts.service.js';

/**
 * Accounts & finance: money accounts, income, expenses, transfers. The orders module uses the
 * exported service for profit & loss and the reports' ads / expenses columns.
 */
@Module({
  imports: [AuthModule],
  controllers: [AccountsController],
  providers: [AccountsService],
  exports: [AccountsService],
})
export class AccountsModule {}
