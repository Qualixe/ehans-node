import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { CashFlowPage, ProfitAndLoss } from '@ehans/shared';
import { AdminOnly } from '../auth/admin.guard.js';
import { CashFlowQueryDto, PlQueryDto } from '../accounts/dto/accounts.dto.js';
import { ReportsService } from './reports.service.js';

/** Accounts → Profit & loss (needs order profit, so it lives with the reports). */
@ApiTags('admin: accounts')
@AdminOnly('accounts')
@Controller('admin/accounts/profit-loss')
export class ProfitLossController {
  constructor(private readonly reports: ReportsService) {}

  @Get()
  @ApiOperation({ summary: 'Profit & loss statement for a period' })
  @ApiOkResponse({ description: 'ProfitAndLoss' })
  get(@Query() q: PlQueryDto): Promise<ProfitAndLoss> {
    return this.reports.profitAndLoss(q.period ?? 'this_month');
  }
}

/** Accounts → Profit & cash flow (demo pageProfit). */
@ApiTags('admin: accounts')
@AdminOnly('accounts')
@Controller('admin/accounts/cash-flow')
export class CashFlowController {
  constructor(private readonly reports: ReportsService) {}

  @Get()
  @ApiOperation({ summary: 'Daily profit, cash position, cash flow and profit per product' })
  @ApiOkResponse({ description: 'CashFlowPage' })
  get(@Query() q: CashFlowQueryDto): Promise<CashFlowPage> {
    return this.reports.cashFlow(q.days ?? 7);
  }
}
