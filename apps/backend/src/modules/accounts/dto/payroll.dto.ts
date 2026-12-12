import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  BILL_KINDS,
  type BillInput,
  type BillKind,
  type BillPaymentInput,
  type EmployeeInput,
  type PayrollPaymentInput,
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
}

export class PurchaseItemDto {
  @ApiProperty()
  @IsUUID()
  productId: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  variantId: string | null;

  @ApiProperty({ minimum: 1 })
  @IsInt({ message: 'Pieces are whole numbers.' })
  @Min(1, { message: 'Type how many pieces.' })
  @Max(1_000_000)
  quantity: number;

  @ApiProperty({ minimum: 1 })
  @IsInt({ message: 'Cost is whole taka.' })
  @Min(1, { message: 'Type the cost per piece.' })
  @Max(MONEY_MAX)
  unitCost: number;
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
  @ArrayMinSize(1, { message: 'Add at least one product.' })
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => PurchaseItemDto)
  items: PurchaseItemDto[];

  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(MONEY_MAX)
  paid: number;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  accountId: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(200)
  note: string | null;

  @ApiProperty()
  @IsBoolean()
  addStock: boolean;

  @ApiProperty()
  @IsBoolean()
  updateCost: boolean;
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
