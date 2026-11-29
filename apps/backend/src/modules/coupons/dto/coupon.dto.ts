import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  COUPON_CODE,
  COUPON_KINDS,
  type CouponInput,
  type CouponKind,
  type CouponStateFilter,
} from '@ehans/shared';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const upper = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;
const blankToNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? null : value;

/** Create / edit a coupon (Marketing → Coupons). */
export class CouponInputDto implements CouponInput {
  @ApiProperty({ example: 'EID10', description: 'Saved upper-case' })
  @Transform(upper)
  @IsString()
  @Matches(COUPON_CODE, {
    message: 'The code may use letters, numbers, - and _ (3 to 30 characters).',
  })
  code: string;

  @ApiPropertyOptional({ maxLength: 200, nullable: true })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(200)
  description: string | null;

  @ApiProperty({ enum: COUPON_KINDS })
  @IsIn(COUPON_KINDS)
  kind: CouponKind;

  @ApiProperty({ description: 'percent: 1-100; fixed: taka; free_shipping: 0' })
  @IsInt({ message: 'The discount must be a whole number.' })
  @Min(0)
  @Max(1_000_000)
  value: number;

  @ApiProperty({ description: 'Products total needed, 0 = any' })
  @IsInt()
  @Min(0)
  @Max(10_000_000)
  minSubtotal: number;

  @ApiPropertyOptional({ nullable: true, description: 'percent only: taka cap' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  maxDiscount: number | null;

  @ApiPropertyOptional({ nullable: true, description: 'null = unlimited' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  usageLimit: number | null;

  @ApiPropertyOptional({ nullable: true, description: 'Uses per phone, null = unlimited' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  perCustomerLimit: number | null;

  @ApiPropertyOptional({ nullable: true, format: 'date-time' })
  @IsOptional()
  @IsISO8601()
  startsAt: string | null;

  @ApiPropertyOptional({ nullable: true, format: 'date-time' })
  @IsOptional()
  @IsISO8601()
  endsAt: string | null;

  @ApiProperty()
  @IsBoolean()
  isActive: boolean;
}

export class CouponActiveDto {
  @ApiProperty()
  @IsBoolean()
  isActive: boolean;
}

export class ListCouponsQueryDto {
  @ApiPropertyOptional({ enum: ['all', 'active', 'scheduled', 'expired', 'used_up', 'disabled'] })
  @IsOptional()
  @IsIn(['all', 'active', 'scheduled', 'expired', 'used_up', 'disabled'])
  state?: CouponStateFilter;

  @ApiPropertyOptional({ description: 'Code or description contains' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  q?: string;
}

export class CouponIdParamDto {
  @ApiProperty()
  @IsUUID()
  id: string;
}
