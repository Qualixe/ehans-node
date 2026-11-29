import { ApiProperty } from '@nestjs/swagger';
import type { StoreSettings, StoreStatus } from '@ehans/shared';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsInt,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Settings → Store settings. */
export class StoreSettingsDto implements StoreSettings {
  @ApiProperty({ example: 'Ehans Mart' })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Enter the store name.' })
  @MaxLength(80)
  name: string;

  @ApiProperty({ example: '+8801841650668' })
  @Transform(trim)
  @IsString()
  @Matches(/^\+?[0-9 -]{6,20}$/, { message: 'Enter a phone number (digits, +, spaces).' })
  phone: string;

  @ApiProperty({ example: '8801841650668', description: 'International digits, no +' })
  @Transform(({ value }) => (typeof value === 'string' ? value.replace(/[^0-9]/g, '') : value))
  @IsString()
  @Matches(/^[0-9]{8,15}$/, {
    message: 'Enter the WhatsApp number with country code, e.g. 8801XXXXXXXXX.',
  })
  whatsapp: string;

  @ApiProperty({ example: 'info@example.com' })
  @Transform(trim)
  @IsEmail({}, { message: 'Enter a valid email address.' })
  @MaxLength(254)
  email: string;

  @ApiProperty({ example: 'Kaunia, Rangpur 5400, Bangladesh' })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Enter the store address.' })
  @MaxLength(200)
  address: string;

  @ApiProperty({ enum: ['live', 'paused'] })
  @IsIn(['live', 'paused'])
  status: StoreStatus;

  @ApiProperty({ minimum: 0, maximum: 5000 })
  @IsInt({ message: 'Delivery charges are whole taka.' })
  @Min(0, { message: 'Delivery charges can’t be negative.' })
  @Max(5000, { message: 'Delivery charges are at most ৳5000.' })
  deliveryInsideDhaka: number;

  @ApiProperty({ minimum: 0, maximum: 5000 })
  @IsInt({ message: 'Delivery charges are whole taka.' })
  @Min(0, { message: 'Delivery charges can’t be negative.' })
  @Max(5000, { message: 'Delivery charges are at most ৳5000.' })
  deliveryOutsideDhaka: number;

  @ApiProperty({ minimum: 0 })
  @IsInt({ message: 'The order value target is whole taka.' })
  @Min(0, { message: 'The order value target can’t be negative.' })
  @Max(10_000_000)
  aovTarget: number;
}
