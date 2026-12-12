import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  AccountStatement,
  AccountTransaction,
  CategoryAmount,
  AccountsMonth,
  AccountsOverview,
  AccountsPlan,
  AdminUser,
  MoneyAccount,
  TransactionsPage,
} from '@ehans/shared';
import { AdminOnly, CurrentAdmin } from '../auth/admin.guard.js';
import { AccountsService } from './accounts.service.js';
import { MonthQueryDto } from './dto/payroll.dto.js';
import {
  AccountIdParamDto,
  AccountsPlanDto,
  MoneyAccountDto,
  TransactionDto,
  TransactionFiltersDto,
} from './dto/accounts.dto.js';

@ApiTags('admin: accounts')
@AdminOnly('accounts')
@Controller('admin/accounts')
export class AccountsController {
  constructor(private readonly accounts: AccountsService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Balances, this month’s income and expenses, recent entries' })
  @ApiOkResponse({ description: 'AccountsOverview' })
  overview(@Query() q: MonthQueryDto): Promise<AccountsOverview> {
    return this.accounts.overview(q.month);
  }

  @Get('month')
  @ApiOperation({
    summary: 'A month of entries with opening balances (Cash book, Income, Expenses)',
  })
  @ApiOkResponse({ description: 'AccountsMonth' })
  month(@Query() q: MonthQueryDto): Promise<AccountsMonth> {
    return this.accounts.month(q.month);
  }

  @Put('plan')
  @ApiOperation({ summary: 'Monthly budgets, owner salary and the staff salary day' })
  @ApiOkResponse({ description: 'AccountsPlan' })
  savePlan(@Body() body: AccountsPlanDto, @CurrentAdmin() admin: AdminUser): Promise<AccountsPlan> {
    return this.accounts.setPlan(body, admin);
  }

  @Get('spending')
  @ApiOperation({ summary: 'Money out by category over the last 30 days' })
  @ApiOkResponse({ description: 'CategoryAmount[]' })
  spending(): Promise<CategoryAmount[]> {
    return this.accounts.spending(30);
  }

  @Get('money/:id/statement')
  @ApiOperation({ summary: 'An account’s entries with the running balance' })
  @ApiOkResponse({ description: 'AccountStatement' })
  statement(@Param() { id }: AccountIdParamDto): Promise<AccountStatement> {
    return this.accounts.statement(id);
  }

  @Get('money')
  @ApiOkResponse({ description: 'MoneyAccount[]' })
  list(): Promise<MoneyAccount[]> {
    return this.accounts.accounts();
  }

  @Post('money')
  @ApiOperation({ summary: 'Add a money account (cash, mobile banking, bank)' })
  @ApiOkResponse({ description: 'MoneyAccount' })
  create(@Body() body: MoneyAccountDto, @CurrentAdmin() admin: AdminUser): Promise<MoneyAccount> {
    return this.accounts.createAccount(body, admin);
  }

  @Put('money/:id')
  @ApiOkResponse({ description: 'MoneyAccount' })
  update(
    @Param() { id }: AccountIdParamDto,
    @Body() body: MoneyAccountDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<MoneyAccount> {
    return this.accounts.updateAccount(id, body, admin);
  }

  @Delete('money/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  @ApiOperation({ summary: 'Delete an account that has no transactions' })
  async remove(
    @Param() { id }: AccountIdParamDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<void> {
    await this.accounts.removeAccount(id, admin);
  }

  @Get('transactions')
  @ApiOperation({ summary: 'Income, expenses and transfers, newest first, 25 per page' })
  @ApiOkResponse({ description: 'TransactionsPage' })
  transactions(@Query() filters: TransactionFiltersDto): Promise<TransactionsPage> {
    return this.accounts.transactions(filters);
  }

  @Post('transactions')
  @ApiOperation({ summary: 'Record income, an expense or a transfer' })
  @ApiOkResponse({ description: 'AccountTransaction' })
  add(@Body() body: TransactionDto, @CurrentAdmin() admin: AdminUser): Promise<AccountTransaction> {
    return this.accounts.addTransaction(body, admin);
  }

  @Delete('transactions/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  async removeTransaction(
    @Param() { id }: AccountIdParamDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<void> {
    await this.accounts.removeTransaction(id, admin);
  }
}
