import { Body, Controller, Delete, Get, Post } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { LegacyCustomersSummary, LegacyImportResult } from '@ehans/shared';
import { AdminOnly } from '../auth/admin.guard.js';
import { LegacyImportDto } from './dto/legacy-customers.dto.js';
import { LegacyCustomersService } from './legacy-customers.service.js';

/** Customers → Import old customers (section "customers"). */
@ApiTags('admin: customers')
@AdminOnly('customers')
@Controller('admin/legacy-customers')
export class LegacyCustomersController {
  constructor(private readonly legacy: LegacyCustomersService) {}

  @Get()
  @ApiOperation({ summary: 'How many old-website numbers are imported' })
  @ApiOkResponse({ description: 'LegacyCustomersSummary' })
  summary(): Promise<LegacyCustomersSummary> {
    return this.legacy.summary();
  }

  @Post()
  @ApiOperation({ summary: 'Save one batch of old-website numbers (number + order count)' })
  @ApiOkResponse({ description: 'LegacyImportResult' })
  import(@Body() body: LegacyImportDto): Promise<LegacyImportResult> {
    return this.legacy.import(body.rows);
  }

  @Delete()
  @ApiOperation({ summary: 'Remove every imported old-website number' })
  @ApiOkResponse({ description: '{ removed }' })
  clear(): Promise<{ removed: number }> {
    return this.legacy.clear();
  }
}
