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
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AdminUser, MarketingOverview, SmsCampaignRow } from '@ehans/shared';
import { AdminOnly, CurrentAdmin } from '../auth/admin.guard.js';
import {
  AdCampaignBodyDto,
  CampaignActiveDto,
  MarketingIdDto,
  SmsCampaignBodyDto,
} from './dto/marketing.dto.js';
import { MarketingService } from './marketing.service.js';

@ApiTags('admin: marketing')
@AdminOnly('marketing')
@Controller('admin/marketing')
export class MarketingController {
  constructor(private readonly marketing: MarketingService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'KPIs, ad campaigns, SMS audiences and history' })
  @ApiOkResponse({ description: 'MarketingOverview' })
  overview(): Promise<MarketingOverview> {
    return this.marketing.overview();
  }

  @Post('campaigns')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  async create(@Body() body: AdCampaignBodyDto, @CurrentAdmin() admin: AdminUser): Promise<void> {
    await this.marketing.create(body, admin);
  }

  @Put('campaigns/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  async update(
    @Param() { id }: MarketingIdDto,
    @Body() body: AdCampaignBodyDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<void> {
    await this.marketing.update(id, body, admin);
  }

  @Put('campaigns/:id/active')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Mark a campaign active or paused (a record; Meta is not contacted)' })
  @ApiNoContentResponse()
  async active(
    @Param() { id }: MarketingIdDto,
    @Body() body: CampaignActiveDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<void> {
    await this.marketing.setActive(id, body.isActive, admin);
  }

  @Delete('campaigns/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  async remove(@Param() { id }: MarketingIdDto, @CurrentAdmin() admin: AdminUser): Promise<void> {
    await this.marketing.remove(id, admin);
  }

  @Post('sms')
  @ApiOperation({ summary: 'Send an SMS campaign (real messages, in the background)' })
  @ApiOkResponse({ description: 'SmsCampaignRow' })
  sendSms(
    @Body() body: SmsCampaignBodyDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<SmsCampaignRow> {
    return this.marketing.sendSms(body, admin);
  }
}
