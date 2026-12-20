import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { DashboardOverview, SalesReport } from '@ehans/shared';
import { AdminOnly } from '../auth/admin.guard.js';
import { DashboardQueryDto, ReportQueryDto } from './dto/reports.dto.js';
import { ReportsService } from './reports.service.js';

@ApiTags('admin: reports')
@Controller('admin/reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  /** Every staff member sees the dashboard; the sales report needs the Reports section. */
  @Get('dashboard')
  @AdminOnly()
  @ApiOperation({
    summary: 'Dashboard for a date range: KPIs vs the period before, order flow, charts, team race',
  })
  @ApiOkResponse({ description: 'DashboardOverview' })
  dashboard(@Query() q: DashboardQueryDto): Promise<DashboardOverview> {
    return this.reports.dashboard(q);
  }

  @Get()
  @AdminOnly('analytics')
  @ApiOperation({
    summary:
      'Sales report: orders → sold → profit → delivery balance → final profit, by product and day',
  })
  @ApiOkResponse({ description: 'SalesReport' })
  report(@Query() q: ReportQueryDto): Promise<SalesReport> {
    return this.reports.salesReport(q);
  }
}
