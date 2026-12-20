import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { AccountsController } from './accounts.controller.js';
import { AccountsService } from './accounts.service.js';
import { PayrollController } from './payroll.controller.js';
import { PayrollService } from './payroll.service.js';
import { SuppliersService } from './suppliers.service.js';

/**
 * Accounts & finance: money accounts, income, expenses, transfers, suppliers, salary & bills. The orders module uses the
 * exported service for profit & loss and the reports' ads / expenses columns.
 */
@Module({
  imports: [AuthModule, CatalogModule, SettingsModule, UploadsModule],
  controllers: [AccountsController, PayrollController],
  providers: [AccountsService, SuppliersService, PayrollService],
  exports: [AccountsService],
})
export class AccountsModule {}
