import { Body, Controller, Get, Header, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import {
  type AdminUser,
  type BkashCallbackResult,
  type OrderPaymentInfo,
  type PaymentSettingsView,
} from '@ehans/shared';
import { Transform } from 'class-transformer';
import { IsString, Matches, MaxLength } from 'class-validator';
import { AdminOnly, CurrentAdmin } from '../auth/admin.guard.js';
import { BkashService } from '../payments/bkash.service.js';
import { BkashCallbackDto } from '../payments/dto/payments.dto.js';
import { OrderPaymentsService } from './order-payments.service.js';

export class PaymentOrderParamDto {
  @ApiProperty()
  // EH + yymmdd + 5 letters/digits (checkout.service orderNumber())
  @Matches(/^[A-Z]{2}\d{6}[A-Z0-9]{5}$/)
  number: string;
}

export class RefundDto {
  @ApiProperty({ maxLength: 200 })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(200)
  reason: string;
}

@ApiTags('payments')
@Controller()
export class OrderPaymentsController {
  constructor(
    private readonly payments: OrderPaymentsService,
    private readonly bkash: BkashService,
  ) {}

  /** The storefront's callback page forwards what bKash put on the return URL. */
  @Post('payments/bkash/callback')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Settle a bKash payment after the shopper returns (server-to-server check)',
  })
  @ApiOkResponse({ description: 'BkashCallbackResult' })
  callback(@Body() body: BkashCallbackDto): Promise<BkashCallbackResult> {
    return this.payments.callback(body.paymentID, body.status);
  }

  @Get('admin/payments/overview')
  @AdminOnly('settings')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Settings → Payments: bKash settings (secrets hidden) and 30-day numbers',
  })
  async overview(): Promise<PaymentSettingsView> {
    return this.payments.stats(await this.bkash.view());
  }

  @Get('admin/order-payments/:number')
  @AdminOnly('orders')
  @ApiOkResponse({ description: 'OrderPaymentInfo' })
  info(@Param() { number }: PaymentOrderParamDto): Promise<OrderPaymentInfo> {
    return this.payments.info(number);
  }

  @Post('admin/order-payments/:number/check')
  @AdminOnly('orders')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Ask bKash for the payment status and fix our record' })
  check(@Param() { number }: PaymentOrderParamDto, @CurrentAdmin() admin: AdminUser) {
    return this.payments.check(number, admin);
  }

  @Post('admin/order-payments/:number/refund')
  @AdminOnly('orders')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Refund the whole bKash payment' })
  refund(
    @Param() { number }: PaymentOrderParamDto,
    @Body() body: RefundDto,
    @CurrentAdmin() admin: AdminUser,
  ) {
    return this.payments.refund(number, body.reason, admin);
  }
}
