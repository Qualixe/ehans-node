import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  DELIVERY_OFFER_TARGETS,
  DELIVERY_OFFER_ZONES,
  type DeliveryOfferInput,
  type DeliveryOfferTarget,
  type DeliveryOfferZone,
} from '@ehans/shared';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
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
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class DeliveryOfferDto implements DeliveryOfferInput {
  @ApiProperty({ maxLength: 100 })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Give the offer a name.' })
  @MaxLength(100)
  name: string;

  @ApiProperty({ enum: DELIVERY_OFFER_TARGETS })
  @IsIn(DELIVERY_OFFER_TARGETS)
  target: DeliveryOfferTarget;

  @ApiProperty({ description: 'Products total the order needs (taka); 0 = any' })
  @IsInt()
  @Min(0)
  @Max(10_000_000)
  minSubtotal: number;

  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(500)
  @IsUUID('all', { each: true })
  productIds: string[];

  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  landingPageIds: string[];

  @ApiProperty({ enum: ['free', 'custom'] })
  @IsIn(['free', 'custom'])
  kind: 'free' | 'custom';

  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(100_000)
  insideFee: number;

  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(100_000)
  outsideFee: number;

  @ApiProperty({ enum: DELIVERY_OFFER_ZONES })
  @IsIn(DELIVERY_OFFER_ZONES)
  zone: DeliveryOfferZone;

  @ApiProperty()
  @IsBoolean()
  isActive: boolean;

  @ApiPropertyOptional({ example: '2026-12-31', nullable: true })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Pick a real end date.' })
  endsOn: string | null;
}

export class DeliveryOfferActiveDto {
  @ApiProperty()
  @IsBoolean()
  isActive: boolean;
}
