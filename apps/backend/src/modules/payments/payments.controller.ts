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
import type { AdminUser, BkashSettingsView, PublicPaymentOptions } from '@ehans/shared';
import { AdminOnly, CurrentAdmin } from '../auth/admin.guard.js';
import { BkashService } from './bkash.service.js';
import { BkashSettingsDto } from './dto/payments.dto.js';

/** Settings → Payments (section `settings`) and what checkout may offer (public). */
@ApiTags('payments')
@Controller()
export class PaymentsController {
  constructor(private readonly bkash: BkashService) {}

  @Get('store/payments')
  @Header('Cache-Control', 'public, max-age=30')
  @ApiOperation({ summary: 'Online payments the checkout may offer' })
  @ApiOkResponse({ description: 'PublicPaymentOptions' })
  options(): Promise<PublicPaymentOptions> {
    return this.bkash.publicOptions();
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
}
