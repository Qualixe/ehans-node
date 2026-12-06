import { Body, Controller, Delete, Get, Header, Param, Post, Put } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  AdminUser,
  SmsLogRow,
  SmsOverview,
  SmsSendResult,
  SmsSettingsView,
} from '@ehans/shared';
import { AdminOnly, CurrentAdmin } from '../auth/admin.guard.js';
import {
  SmsGatewayDto,
  SmsGatewayParamDto,
  SmsGatewayTestDto,
  SmsProviderDto,
  SmsSendDto,
  SmsSettingsDto,
} from './dto/sms.dto.js';
import { SmsService } from './sms.service.js';

/** Settings → SMS (section `settings`) and the order page's SMS box (section `orders`). */
@ApiTags('admin-sms')
@Controller('admin/sms')
export class SmsController {
  constructor(private readonly sms: SmsService) {}

  @Get()
  @AdminOnly('settings')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'SMS settings (key hidden), balance and the latest messages' })
  @ApiOkResponse()
  overview(): Promise<SmsOverview> {
    return this.sms.overview();
  }

  @Put('settings')
  @AdminOnly('settings')
  @ApiOperation({ summary: 'Save the BulkSMSBD key, sender ID and order messages' })
  save(@Body() body: SmsSettingsDto, @CurrentAdmin() admin: AdminUser): Promise<SmsSettingsView> {
    return this.sms.save(body, admin);
  }

  @Put('gateways/:id')
  @AdminOnly('settings')
  @ApiOperation({ summary: 'Save one SMS gateway (Alpha, SSL, Green Web, MiM, REVE, Twilio)' })
  saveGateway(
    @Param() { id }: SmsGatewayParamDto,
    @Body() body: SmsGatewayDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<SmsSettingsView> {
    return this.sms.saveGateway(id, body.values, admin);
  }

  @Put('provider')
  @AdminOnly('settings')
  @ApiOperation({ summary: 'Make a connected gateway the one that sends every SMS' })
  setProvider(
    @Body() body: SmsProviderDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<SmsSettingsView> {
    return this.sms.setProvider(body.provider, admin);
  }

  @Delete('key')
  @AdminOnly('settings')
  @ApiOperation({ summary: 'Remove the saved API key (switches order SMS off)' })
  removeKey(@CurrentAdmin() admin: AdminUser): Promise<SmsSettingsView> {
    return this.sms.removeKey(admin);
  }

  @Post('test')
  @AdminOnly('settings')
  @ApiOperation({ summary: 'Send a test SMS with the saved key' })
  test(@Body() body: SmsGatewayTestDto, @CurrentAdmin() admin: AdminUser): Promise<SmsSendResult> {
    return this.sms.sendManual(
      { phone: body.phone, message: 'Test SMS from {store_name}. SMS sending works.' },
      'test',
      admin,
      body.gateway,
    );
  }

  @Post('send')
  @AdminOnly('orders')
  @ApiOperation({ summary: 'Send an SMS to a customer (order page)' })
  send(@Body() body: SmsSendDto, @CurrentAdmin() admin: AdminUser): Promise<SmsSendResult> {
    return this.sms.sendManual(body, 'manual', admin);
  }

  @Get('orders/:number')
  @AdminOnly('orders')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: "An order's SMS history" })
  forOrder(@Param('number') number: string): Promise<SmsLogRow[]> {
    return this.sms.forOrder(number.slice(0, 40));
  }
}
