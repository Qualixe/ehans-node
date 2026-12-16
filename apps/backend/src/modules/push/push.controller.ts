import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Post, Put } from '@nestjs/common';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AdminUser, PushSettingsView, PushTestResult } from '@ehans/shared';
import { AdminOnly, CurrentAdmin } from '../auth/admin.guard.js';
import { PushSettingsDto, PushTokenDto } from './dto/push.dto.js';
import { PushService } from './push.service.js';

@ApiTags('admin: push notifications')
@Controller('admin/push')
export class PushController {
  constructor(private readonly push: PushService) {}

  @Post('tokens')
  @AdminOnly()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  @ApiOperation({ summary: 'The admin app registers this phone for notifications' })
  async register(@Body() body: PushTokenDto, @CurrentAdmin() admin: AdminUser): Promise<void> {
    await this.push.register(admin.id, body.token, body.platform ?? 'android');
  }

  @Post('tokens/remove')
  @AdminOnly()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  @ApiOperation({ summary: 'Signing out on the phone: no more notifications to it' })
  async unregister(@Body() body: PushTokenDto, @CurrentAdmin() admin: AdminUser): Promise<void> {
    await this.push.unregister(admin.id, body.token);
  }

  @Post('test')
  @AdminOnly()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Send a test notification to the signed-in admin's phones" })
  @ApiOkResponse({ description: 'PushTestResult' })
  test(@CurrentAdmin() admin: AdminUser): Promise<PushTestResult> {
    return this.push.test(admin);
  }

  @Get('settings')
  @AdminOnly('settings')
  @ApiOkResponse({ description: 'PushSettingsView' })
  settings(): Promise<PushSettingsView> {
    return this.push.view();
  }

  @Put('settings')
  @AdminOnly('settings')
  @ApiOperation({ summary: 'Save the Firebase service account key' })
  @ApiOkResponse({ description: 'PushSettingsView' })
  save(@Body() body: PushSettingsDto): Promise<PushSettingsView> {
    return this.push.save(body.serviceAccount);
  }

  @Delete('settings')
  @AdminOnly('settings')
  @ApiOkResponse({ description: 'PushSettingsView' })
  remove(): Promise<PushSettingsView> {
    return this.push.remove();
  }
}
