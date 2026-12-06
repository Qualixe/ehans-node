import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AdminUser, CourierSettingsView } from '@ehans/shared';
import { AdminOnly, CurrentAdmin } from '../auth/admin.guard.js';
import { CourierService } from './courier.service.js';
import {
  CarrybeeSettingsDto,
  CourierDefaultsDto,
  CourierParamDto,
  CourierPreferencesDto,
  CourierWebhookDto,
  PathaoSettingsDto,
  SteadfastSettingsDto,
} from './dto/courier-settings.dto.js';

/** Settings → Couriers (section `settings`): Steadfast and Pathao merchant API keys. */
@ApiTags('admin: couriers')
@AdminOnly('settings')
@Controller('admin/couriers')
export class CouriersController {
  constructor(private readonly couriers: CourierService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Courier keys (secrets hidden)' })
  @ApiOkResponse({ description: 'CourierSettingsView' })
  view(): Promise<CourierSettingsView> {
    return this.couriers.view();
  }

  @Put('preferences')
  @ApiOperation({ summary: 'Default courier and sending confirmed orders automatically' })
  savePreferences(
    @Body() body: CourierPreferencesDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<CourierSettingsView> {
    return this.couriers.savePreferences(body, admin);
  }

  @Put('steadfast')
  @ApiOperation({ summary: 'Save the Steadfast API key and secret key' })
  saveSteadfast(
    @Body() body: SteadfastSettingsDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<CourierSettingsView> {
    return this.couriers.saveSteadfast(body, admin);
  }

  @Put('pathao')
  @ApiOperation({ summary: 'Save the Pathao merchant API credentials' })
  savePathao(
    @Body() body: PathaoSettingsDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<CourierSettingsView> {
    return this.couriers.savePathao(body, admin);
  }

  @Put('carrybee')
  @ApiOperation({ summary: 'Save the CarryBee merchant API credentials' })
  saveCarrybee(
    @Body() body: CarrybeeSettingsDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<CourierSettingsView> {
    return this.couriers.saveCarrybee(body, admin);
  }

  @Put(':courier/defaults')
  @ApiOperation({ summary: 'Booking defaults for a courier: parcel weight and rider note' })
  saveDefaults(
    @Param() { courier }: CourierParamDto,
    @Body() body: CourierDefaultsDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<CourierSettingsView> {
    return this.couriers.saveDefaults(courier, { weightKg: body.weightKg, note: body.note }, admin);
  }

  @Put(':courier/webhook')
  @ApiOperation({ summary: 'Make a new webhook secret for a courier, or turn its webhook off' })
  setWebhook(
    @Param() { courier }: CourierParamDto,
    @Body() body: CourierWebhookDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<CourierSettingsView> {
    return this.couriers.setWebhook(courier, body.on, admin);
  }

  @Delete(':courier')
  @ApiOperation({ summary: 'Remove the keys saved on this page (environment keys still apply)' })
  remove(
    @Param() { courier }: CourierParamDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<CourierSettingsView> {
    return this.couriers.removeKeys(courier, admin);
  }

  @Post(':courier/test')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign in to the courier with the keys in use (no parcel is booked)' })
  async test(@Param() { courier }: CourierParamDto): Promise<{ message: string }> {
    return { message: await this.couriers.test(courier) };
  }
}
