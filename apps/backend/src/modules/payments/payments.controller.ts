import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Post,
  Put,
} from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  AdminUser,
  BkashSettingsView,
  ManualPaymentSettings,
  NagadSettingsView,
  PublicPaymentOptions,
  SslcommerzSettingsView,
} from '@ehans/shared';
import { AdminOnly, CurrentAdmin } from '../auth/admin.guard.js';
import { BkashService } from './bkash.service.js';
import {
  BkashSettingsDto,
  ManualPaymentSettingsDto,
  NagadSettingsDto,
  SslcommerzSettingsDto,
} from './dto/payments.dto.js';
import { GatewaysService } from './gateways.service.js';

/** Settings → Payments (section `settings`) and what checkout may offer (public). */
@ApiTags('payments')
@Controller()
export class PaymentsController {
  constructor(
    private readonly bkash: BkashService,
    private readonly gateways: GatewaysService,
  ) {}

  @Get('store/payments')
  @Header('Cache-Control', 'public, max-age=30')
  @ApiOperation({ summary: 'Online payments the checkout may offer' })
  @ApiOkResponse({ description: 'PublicPaymentOptions' })
  async options(): Promise<PublicPaymentOptions> {
    const [bkash, nagad, sslcommerz, manual] = await Promise.all([
      this.bkash.enabled(),
      this.gateways.nagadEnabled(),
      this.gateways.sslEnabled(),
      this.gateways.manual(),
    ]);
    const wallet = (w: ManualPaymentSettings['bkash']) =>
      w.enabled && w.number ? { number: w.number, kind: w.kind } : null;
    return {
      bkash,
      nagad,
      sslcommerz,
      manual: { bkash: wallet(manual.bkash), nagad: wallet(manual.nagad) },
    };
  }

  @Get('admin/payments/bkash')
  @AdminOnly('settings')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'bKash settings (secrets hidden)' })
  view(): Promise<BkashSettingsView> {
    return this.bkash.view();
  }

  @Put('admin/payments/bkash')
  @AdminOnly('settings')
  @ApiOperation({ summary: 'Save the bKash merchant credentials and switch it on or off' })
  save(
    @Body() body: BkashSettingsDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<BkashSettingsView> {
    return this.bkash.save(body, admin);
  }

  @Delete('admin/payments/bkash')
  @AdminOnly('settings')
  @ApiOperation({ summary: 'Remove the saved bKash credentials (switches bKash off)' })
  remove(@CurrentAdmin() admin: AdminUser): Promise<BkashSettingsView> {
    return this.bkash.removeKeys(admin);
  }

  @Post('admin/payments/bkash/test')
  @AdminOnly('settings')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign in to bKash with the saved credentials (no payment is made)' })
  async test(): Promise<{ message: string }> {
    return { message: await this.bkash.test() };
  }

  // ---------------------------------------------------------------- Send Money

  @Put('admin/payments/manual')
  @AdminOnly('settings')
  @ApiOperation({ summary: 'Save the Send Money bKash / Nagad numbers and switch them on or off' })
  saveManual(
    @Body() body: ManualPaymentSettingsDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<ManualPaymentSettings> {
    return this.gateways.saveManual(body, admin);
  }

  // ---------------------------------------------------------------- Nagad

  @Put('admin/payments/nagad')
  @AdminOnly('settings')
  @ApiOperation({ summary: 'Save the Nagad merchant details and keys, switch it on or off' })
  saveNagad(
    @Body() body: NagadSettingsDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<NagadSettingsView> {
    return this.gateways.saveNagad(body, admin);
  }

  @Delete('admin/payments/nagad')
  @AdminOnly('settings')
  @ApiOperation({ summary: 'Remove the saved Nagad keys (switches Nagad off)' })
  removeNagad(@CurrentAdmin() admin: AdminUser): Promise<NagadSettingsView> {
    return this.gateways.removeNagadKeys(admin);
  }

  @Post('admin/payments/nagad/test')
  @AdminOnly('settings')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Check the saved Nagad keys can sign and encrypt (no payment)' })
  async testNagad(): Promise<{ message: string }> {
    return { message: await this.gateways.testNagad() };
  }

  // ---------------------------------------------------------------- SSLCommerz

  @Put('admin/payments/sslcommerz')
  @AdminOnly('settings')
  @ApiOperation({ summary: 'Save the SSLCommerz store ID and password, switch it on or off' })
  saveSsl(
    @Body() body: SslcommerzSettingsDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<SslcommerzSettingsView> {
    return this.gateways.saveSsl(body, admin);
  }

  @Delete('admin/payments/sslcommerz')
  @AdminOnly('settings')
  @ApiOperation({ summary: 'Remove the saved SSLCommerz password (switches it off)' })
  removeSsl(@CurrentAdmin() admin: AdminUser): Promise<SslcommerzSettingsView> {
    return this.gateways.removeSslKeys(admin);
  }

  @Post('admin/payments/sslcommerz/test')
  @AdminOnly('settings')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Check the SSLCommerz store ID and password (no payment)' })
  async testSsl(): Promise<{ message: string }> {
    return { message: await this.gateways.testSsl() };
  }
}
