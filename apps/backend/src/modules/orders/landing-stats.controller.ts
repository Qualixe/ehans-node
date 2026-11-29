import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { LandingStats } from '@ehans/shared';
import { AdminOnly } from '../auth/admin.guard.js';
import { OrderStatsService } from './order-stats.service.js';

/** Landing Pages list: how many orders each page brought (orders live in this module). */
@ApiTags('landing pages')
@AdminOnly('marketing')
@Controller('admin/landing-stats')
export class LandingStatsController {
  constructor(private readonly stats: OrderStatsService) {}

  @Get()
  @ApiOperation({ summary: 'Orders, delivered and order value per landing page id' })
  @ApiOkResponse({ description: 'Record<landingPageId, LandingStats>' })
  get(): Promise<Record<string, LandingStats>> {
    return this.stats.landingStats();
  }
}
