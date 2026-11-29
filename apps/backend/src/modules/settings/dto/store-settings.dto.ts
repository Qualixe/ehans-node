import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  FACEBOOK_PIXEL_ID,
  GOOGLE_TAG_ID,
  type StoreSettings,
  type StoreStatus,
  TIKTOK_PIXEL_ID,
  type TrackingSettings,
} from '@ehans/shared';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Settings → Store settings (the logo and icon are saved separately, under Branding). */
export class StoreSettingsDto implements Omit<StoreSettings, 'logo' | 'favicon'> {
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

const flag = ({ value }: { value: unknown }) => value === true || value === '1' || value === 'true';

/** Settings → Branding (multipart: optional `logo` and `favicon` files plus these flags). */
export class BrandingDto {
  @ApiPropertyOptional({ description: '1 = back to the bundled logo' })
  @IsOptional()
  @Transform(flag)
  @IsBoolean()
  resetLogo?: boolean;

  @ApiPropertyOptional({ description: '1 = back to the bundled icon' })
  @IsOptional()
  @Transform(flag)
  @IsBoolean()
  resetFavicon?: boolean;
}

const blankToNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value;

/** Marketing → Pixels & tracking. */
export class TrackingSettingsDto implements TrackingSettings {
  @ApiPropertyOptional({ nullable: true, example: '123456789012345' })
  @IsOptional()
  @Transform(blankToNull)
  @Matches(FACEBOOK_PIXEL_ID, { message: 'The Facebook Pixel ID is 10 to 20 digits.' })
  facebookPixelId: string | null;

  @ApiPropertyOptional({ nullable: true, example: 'G-ABC123XYZ' })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() || null : value,
  )
  @Matches(GOOGLE_TAG_ID, {
    message: 'The Google tag ID looks like G-XXXXXXX (Analytics) or AW-123456789 (Ads).',
  })
  googleTagId: string | null;

  @ApiPropertyOptional({ nullable: true, example: 'C1ABCDEF2GHIJKLMN3OP' })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() || null : value,
  )
  @Matches(TIKTOK_PIXEL_ID, { message: 'The TikTok Pixel ID is 15 to 25 letters and digits.' })
  tiktokPixelId: string | null;
}
