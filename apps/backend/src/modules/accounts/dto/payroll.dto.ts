import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  BILL_KINDS,
  type BillInput,
  type BillKind,
  type BillPaymentInput,
  type EmployeeInput,
  type PayrollPaymentInput,
  SALARY_ADJUSTMENT_KINDS,
  type SalaryAdjustmentInput,
  type SalaryAdjustmentKind,
  type SalaryAdjustmentsInput,
  type SalaryChangeInput,
  type SupplierInput,
  type SupplierPaymentInput,
  type SupplierPurchaseInput,
} from '@ehans/shared';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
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
  ValidateNested,
} from 'class-validator';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const blankToNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? null : value;
const MONEY_MAX = 100_000_000;

export class MonthQueryDto {
  @ApiPropertyOptional({ example: '2026-11' })
  @IsOptional()
  @Matches(MONTH, { message: 'Pick a month.' })
  month?: string;
}

export class SupplierDto implements SupplierInput {
  @ApiProperty({ maxLength: 100 })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Type the supplier name.' })
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(20)
  phone: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(200)
  address: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(200)
  note: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(20)
  whatsapp?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(200)
  website?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(300)
  photo?: string | null;

  @ApiPropertyOptional({ type: [String], description: 'Products they supply (catalog ids)' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1000)
  @IsUUID('all', { each: true })
  productIds?: string[];
}

export class PurchaseItemDto {
  @ApiProperty({ maxLength: 255, description: 'Any product name' })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Type the product name.' })
  @MaxLength(255)
  name: string;

  @ApiProperty({ minimum: 0, description: 'Pieces, 0 = not given' })
  @IsInt({ message: 'Pieces are whole numbers.' })
  @Min(0)
  @Max(1_000_000)
  quantity: number;

  @ApiProperty({ minimum: 1, description: 'What the line cost (taka)' })
  @IsInt({ message: 'Total price is whole taka.' })
  @Min(1, { message: 'Type the total price.' })
  @Max(MONEY_MAX)
  total: number;
}

export class SupplierPurchaseDto implements SupplierPurchaseInput {
  @ApiProperty()
  @IsUUID()
  supplierId: string;

  @ApiProperty({ example: '2026-11-29' })
  @Matches(DAY, { message: 'Choose a date.' })
  date: string;

  @ApiProperty({ type: [PurchaseItemDto] })
  @IsArray()
  @ArrayMinSize(1, { message: 'Type a product name and its total price.' })
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => PurchaseItemDto)
  items: PurchaseItemDto[];

  @ApiProperty({ description: 'Paid in full from this account' })
  @IsUUID('all', { message: 'Choose the account it was paid from.' })
  accountId: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(200)
  note: string | null;
}

export class MoneyOutDto implements SupplierPaymentInput {
  @ApiProperty({ example: '2026-11-29' })
  @Matches(DAY, { message: 'Choose a date.' })
  date: string;

  @ApiProperty({ minimum: 1 })
  @IsInt({ message: 'The amount is whole taka.' })
  @Min(1, { message: 'Type the amount.' })
  @Max(MONEY_MAX)
  amount: number;

  @ApiProperty()
  @IsUUID('all', { message: 'Choose the account it was paid from.' })
  accountId: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(200)
  note: string | null;
}

export class EmployeeDto implements EmployeeInput {
  @ApiProperty({ maxLength: 100 })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Type the name.' })
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(100)
  role: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(20)
  phone: string | null;

  @ApiProperty({ minimum: 1 })
  @IsInt({ message: 'The salary is whole taka.' })
  @Min(1, { message: 'Type the monthly salary.' })
  @Max(MONEY_MAX)
  salary: number;

  @ApiPropertyOptional({ nullable: true, example: '2026-01-15' })
  @IsOptional()
  @Matches(DAY, { message: 'Pick a real joining date.' })
  joinedOn: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  accountId: string | null;

  @ApiProperty()
  @IsBoolean()
  isActive: boolean;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(200)
  address?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(300)
  photo?: string | null;

  @ApiPropertyOptional({ nullable: true, example: '2026-12-01' })
  @IsOptional()
  @Transform(blankToNull)
  @Matches(DAY, { message: 'Pick the day they left.' })
  leftOn?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(200)
  leftReason?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  nightRate?: number | null;
}

export class EmployeeOrderDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(500)
  @IsUUID('all', { each: true })
  ids: string[];
}

export class SalaryChangeDto implements SalaryChangeInput {
  @ApiProperty({ example: '2026-12-01' })
  @Matches(DAY, { message: 'Pick the day it starts.' })
  date: string;

  @ApiProperty({ minimum: 1 })
  @IsInt({ message: 'The salary is whole taka.' })
  @Min(1, { message: 'Type the new monthly salary.' })
  @Max(MONEY_MAX)
  salary: number;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(200)
  note: string | null;
}

export class SalaryAdjustmentDto implements SalaryAdjustmentInput {
  @ApiProperty({ example: '2026-11' })
  @Matches(MONTH, { message: 'Pick a month.' })
  month: string;

  @ApiProperty({ enum: SALARY_ADJUSTMENT_KINDS })
  @IsIn(SALARY_ADJUSTMENT_KINDS)
  kind: SalaryAdjustmentKind;

  @ApiProperty({ minimum: 0 })
  @IsInt({ message: 'The amount is whole taka.' })
  @Min(0)
  @Max(MONEY_MAX)
  amount: number;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  nights?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  rate?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(200)
  note: string | null;
}

/** night: { nights, rate } or { amount }; bonus / cut: { amount, note } (null = none). */
export class SalaryAdjustmentsDto implements SalaryAdjustmentsInput {
  @ApiProperty({ example: '2026-11' })
  @Matches(MONTH, { message: 'Pick a month.' })
  month: string;

  @ApiPropertyOptional({ nullable: true, type: Object })
  @IsOptional()
  @Transform(({ value }) => checkAdjust(value, ['nights', 'rate', 'amount']))
  night: SalaryAdjustmentsInput['night'];

  @ApiPropertyOptional({ nullable: true, type: Object })
  @IsOptional()
  @Transform(({ value }) => checkAdjust(value, ['amount', 'note']))
  bonus: SalaryAdjustmentsInput['bonus'];

  @ApiPropertyOptional({ nullable: true, type: Object })
  @IsOptional()
  @Transform(({ value }) => checkAdjust(value, ['amount', 'note']))
  cut: SalaryAdjustmentsInput['cut'];
}

/** Keeps only known keys: whole numbers 0–100,000,000 and a note of up to 200 letters. */
function checkAdjust(value: unknown, keys: string[]) {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'object') return null;
  const out: Record<string, number | string | null> = {};
  for (const k of keys) {
    const v = (value as Record<string, unknown>)[k];
    if (v === undefined) continue;
    if (k === 'note') out.note = typeof v === 'string' ? v.trim().slice(0, 200) || null : null;
    else if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= MONEY_MAX) out[k] = v;
  }
  return out;
}

export class PayrollPaymentDto extends MoneyOutDto implements PayrollPaymentInput {
  @ApiProperty({ example: '2026-11' })
  @Matches(MONTH, { message: 'Pick a month.' })
  month: string;

  @ApiProperty({ enum: ['salary', 'advance'] })
  @IsIn(['salary', 'advance'])
  kind: 'salary' | 'advance';
}

export class BillDto implements BillInput {
  @ApiProperty({ maxLength: 100 })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Type the bill name.' })
  @MaxLength(100)
  name: string;

  @ApiProperty({ enum: Object.keys(BILL_KINDS) })
  @IsIn(Object.keys(BILL_KINDS))
  kind: BillKind;

  @ApiProperty({ minimum: 1 })
  @IsInt({ message: 'The amount is whole taka.' })
  @Min(1, { message: 'Type the monthly amount.' })
  @Max(MONEY_MAX)
  amount: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 28, default: 1 })
  @IsOptional()
  @IsInt({ message: 'Pick the day the bill is due.' })
  @Min(1)
  @Max(28, { message: 'Pick a day from 1 to 28.' })
  dueDay?: number;

  @ApiProperty()
  @IsBoolean()
  isActive: boolean;
}

export class BillPaymentDto extends MoneyOutDto implements BillPaymentInput {
  @ApiProperty({ example: '2026-11' })
  @Matches(MONTH, { message: 'Pick a month.' })
  month: string;
}

export class SupplierPriceNotesDto {
  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'string' },
    example: { 'anti-lost belt': 'Always ৳110, can get ৳105' },
  })
  @IsObject()
  notes: Record<string, string>;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Note about this supplier (left as is when absent)',
  })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(200)
  note?: string | null;
}
