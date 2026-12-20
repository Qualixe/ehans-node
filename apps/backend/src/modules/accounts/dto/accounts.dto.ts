import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  type AccountsPlan,
  CASH_FLOW_DAYS,
  type CashFlowDays,
  MONEY_ACCOUNT_KINDS,
  type MoneyAccountInput,
  type MoneyAccountKind,
  PL_PERIODS,
  type PlPeriod,
  TRANSACTION_TYPES,
  type TransactionFilters,
  type TransactionInput,
  type TransactionType,
} from '@ehans/shared';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const blankToNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? null : value;

export class MoneyAccountDto implements MoneyAccountInput {
  @ApiProperty({ example: 'bKash (merchant)' })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Enter the account name.' })
  @MaxLength(60)
  name: string;

  @ApiProperty({ enum: MONEY_ACCOUNT_KINDS })
  @IsIn(MONEY_ACCOUNT_KINDS)
  kind: MoneyAccountKind;

  @ApiPropertyOptional({ nullable: true, example: '01XXXXXXXXX' })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(200)
  note: string | null;

  @ApiProperty({ description: 'Taka before the first recorded transaction' })
  @IsInt({ message: 'The opening balance is whole taka.' })
  @Min(-100_000_000)
  @Max(100_000_000)
  openingBalance: number;

  @ApiProperty()
  @IsBoolean()
  isActive: boolean;
}

export class TransactionDto implements TransactionInput {
  @ApiProperty({ enum: TRANSACTION_TYPES })
  @IsIn(TRANSACTION_TYPES)
  type: TransactionType;

  @ApiProperty({ example: '2026-11-29', description: 'Dhaka calendar day' })
  @Matches(DAY, { message: 'Choose a date.' })
  date: string;

  @ApiProperty({ minimum: 1 })
  @IsInt({ message: 'The amount is whole taka.' })
  @Min(1, { message: 'The amount must be at least ৳1.' })
  @Max(100_000_000)
  amount: number;

  @ApiProperty()
  @IsUUID('all', { message: 'Choose an account.' })
  accountId: string;

  @ApiPropertyOptional({ nullable: true, description: 'Transfers: the receiving account' })
  @IsOptional()
  @Transform(blankToNull)
  @IsUUID('all', { message: 'Choose the account the money goes to.' })
  toAccountId: string | null;

  @ApiPropertyOptional({ nullable: true, example: 'ads' })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(30)
  category: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(300)
  note: string | null;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Loans: the lender; COD payouts: the courier',
  })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(100)
  party?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Receipt photo from POST admin/accounts/photos',
  })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(300)
  receipt?: string | null;
}

export class MonthLockDto {
  @ApiProperty({ example: '2026-11' })
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'Pick a month.' })
  month: string;

  @ApiProperty()
  @IsBoolean()
  locked: boolean;
}

export class ExpenseCategoriesDto {
  @ApiProperty({ type: [String], description: "the shop's own categories" })
  @IsArray()
  @ArrayMaxSize(40)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  custom: string[];

  @ApiProperty({ type: [String], description: 'built-in categories taken off the list' })
  @IsArray()
  @ArrayMaxSize(40)
  @IsString({ each: true })
  @MaxLength(30, { each: true })
  hidden: string[];
}

export class YearQueryDto {
  @ApiPropertyOptional({ example: 2026 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  year?: number;
}

export class TransactionFiltersDto implements TransactionFilters {
  @ApiPropertyOptional({ enum: TRANSACTION_TYPES })
  @IsOptional()
  @IsIn(TRANSACTION_TYPES)
  type?: TransactionType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  accountId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(30)
  category?: string;

  @ApiPropertyOptional({ example: '2026-11-01' })
  @IsOptional()
  @Matches(DAY)
  from?: string;

  @ApiPropertyOptional({ example: '2026-11-30' })
  @IsOptional()
  @Matches(DAY)
  to?: string;

  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_000)
  page?: number;

  @ApiPropertyOptional({ description: 'Search notes, account names and amounts', maxLength: 80 })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  q?: string;
}

export class PlQueryDto {
  @ApiPropertyOptional({ enum: Object.keys(PL_PERIODS) })
  @IsOptional()
  @IsIn(Object.keys(PL_PERIODS))
  period?: PlPeriod;
}

export class CashFlowQueryDto {
  @ApiPropertyOptional({ enum: CASH_FLOW_DAYS })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? Number(value) : value))
  @IsIn([...CASH_FLOW_DAYS])
  days?: CashFlowDays;
}

export class AccountIdParamDto {
  @ApiProperty()
  @IsUUID()
  id: string;
}

export class AccountsPlanDto implements AccountsPlan {
  @ApiProperty({
    example: { ads: 60000, packaging: 8000 },
    description: 'taka per month by category',
  })
  @IsObject()
  budgets: AccountsPlan['budgets'];

  @ApiProperty({ maxLength: 80 })
  @IsString()
  @MaxLength(80)
  ownerName: string;

  @ApiProperty({ minimum: 0 })
  @IsInt({ message: 'The salary is whole taka.' })
  @Min(0)
  @Max(100_000_000)
  ownerSalary: number;

  @ApiProperty({ minimum: 1, maximum: 28 })
  @IsInt()
  @Min(1)
  @Max(28, { message: 'Pick a day from 1 to 28.' })
  salaryDay: number;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(300)
  ownerPhoto?: string | null;

  // set through their own calls (PUT categories / lock); accepted and ignored here
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  customExpenses?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  hiddenExpenses?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  unlocked?: string[];
}
