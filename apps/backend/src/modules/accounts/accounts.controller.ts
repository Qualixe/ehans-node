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
  BadRequestException,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiConsumes,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type {
  AccountStatement,
  AccountTransaction,
  CategoryAmount,
  AccountsMonth,
  AccountsOverview,
  AccountsPlan,
  AccountsYear,
  AdminUser,
  MoneyAccount,
  TransactionsPage,
} from '@ehans/shared';
import { AdminOnly, CurrentAdmin } from '../auth/admin.guard.js';
import {
  MAX_PRODUCT_IMAGE_BYTES,
  type UploadedImage,
  UploadsService,
} from '../uploads/uploads.service.js';
import { AccountsService } from './accounts.service.js';
import { MonthQueryDto } from './dto/payroll.dto.js';
import {
  AccountIdParamDto,
  AccountsPlanDto,
  ExpenseCategoriesDto,
  MoneyAccountDto,
  MonthLockDto,
  TransactionDto,
  TransactionFiltersDto,
  YearQueryDto,
} from './dto/accounts.dto.js';

const photoUpload = FileInterceptor('image', {
  limits: { fileSize: MAX_PRODUCT_IMAGE_BYTES + 1, files: 1 },
});

@ApiTags('admin: accounts')
@AdminOnly('accounts')
@Controller('admin/accounts')
export class AccountsController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly uploads: UploadsService,
  ) {}

  @Get('year')
  @ApiOperation({ summary: 'Year report: money in and out month by month' })
  @ApiOkResponse({ description: 'AccountsYear' })
  year(@Query() q: YearQueryDto): Promise<AccountsYear> {
    return this.accounts.year(q.year);
  }

  @Put('lock')
  @ApiOperation({ summary: 'Unlock a past month for changes, or lock it again' })
  @ApiOkResponse({ description: 'AccountsPlan' })
  lock(@Body() body: MonthLockDto, @CurrentAdmin() admin: AdminUser): Promise<AccountsPlan> {
    return this.accounts.setLock(body.month, body.locked, admin);
  }

  @Put('categories')
  @ApiOperation({ summary: "Expense categories: the shop's own, and built-ins taken off the list" })
  @ApiOkResponse({ description: 'AccountsPlan' })
  categories(
    @Body() body: ExpenseCategoriesDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<AccountsPlan> {
    return this.accounts.setCategories(body, admin);
  }

  @Post('photos')
  @UseInterceptors(photoUpload)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload a receipt or a profile photo (used once the form is saved)' })
  async photo(@UploadedFile() image?: UploadedImage): Promise<{ path: string }> {
    if (!image) throw new BadRequestException(['Choose an image.']);
    const stored = await this.uploads.storeImage(image, 'accounts', MAX_PRODUCT_IMAGE_BYTES);
    return { path: stored.path };
  }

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

  @Get('plan')
  @ApiOperation({ summary: 'Budgets, owner salary, own categories and unlocked months' })
  @ApiOkResponse({ description: 'AccountsPlan' })
  getPlan(): Promise<AccountsPlan> {
    return this.accounts.plan();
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

  @Put('transactions/:id')
  @ApiOperation({ summary: 'Change an entry made in Accounts' })
  @ApiOkResponse({ description: 'AccountTransaction' })
  updateTransaction(
    @Param() { id }: AccountIdParamDto,
    @Body() body: TransactionDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<AccountTransaction> {
    return this.accounts.updateTransaction(id, body, admin);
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
