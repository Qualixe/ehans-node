import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  BUMP_NOTE_MAX,
  CLARITY_ID,
  FACEBOOK_PIXEL_ID,
  GTM_ID,
  META_PURCHASE_TRIGGERS,
  type MetaCapiInput,
  type MetaPurchaseTrigger,
  type PanelSettings,
  type SeoSettings,
  GOOGLE_TAG_ID,
  type StoreSettings,
  type StoreStatus,
  TIKTOK_PIXEL_ID,
  type TrackingSettings,
} from '@ehans/shared';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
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
  ValidateNested,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Settings → Store settings (the logo and icon are saved separately, under Branding). */
export class StoreSettingsDto implements Omit<
  StoreSettings,
  'logo' | 'emailLogo' | 'favicon' | 'bumpNote'
> {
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

  @ApiProperty({
    description: 'Buy it now opens the quick checkout popup (false: goes to /checkout)',
  })
  @IsBoolean()
  quickBuy: boolean;

  @ApiProperty({ description: 'Show the Buy it now button on product pages' })
  @IsBoolean()
  buyNowButton: boolean;

  @ApiPropertyOptional({
    maxLength: BUMP_NOTE_MAX,
    description: 'The line under the checkout order bump ("" = the default text); left out = kept',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(BUMP_NOTE_MAX, {
    message: `The order bump text is at most ${BUMP_NOTE_MAX} characters.`,
  })
  bumpNote?: string;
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

  @ApiPropertyOptional({ nullable: true, example: 'GTM-ABC1234' })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() || null : value,
  )
  @Matches(GTM_ID, { message: 'The Tag Manager container looks like GTM-ABC1234.' })
  gtmId: string | null;

  @ApiPropertyOptional({ nullable: true, example: 'k8x2abcd9q' })
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() || null : value,
  )
  @Matches(CLARITY_ID, { message: 'The Clarity project ID is 6 to 14 letters and digits.' })
  clarityId: string | null;
}

export class MetaCapiDto implements MetaCapiInput {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiPropertyOptional({ description: 'Empty keeps the saved token' })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(500)
  @Matches(/^[A-Za-z0-9_-]+$/, { message: 'The access token has only letters and digits.' })
  token?: string | null;

  @ApiProperty({ description: 'Events Manager test code ("" = live)' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Matches(/^(|[A-Z0-9]{4,20})$/, { message: 'The test event code looks like TEST12345.' })
  testCode: string;

  @ApiProperty({ enum: META_PURCHASE_TRIGGERS, description: 'When Purchase is sent to Meta' })
  @IsIn(META_PURCHASE_TRIGGERS)
  purchaseTrigger: MetaPurchaseTrigger;
}

const trimmed = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class SeoRedirectDto {
  @ApiProperty({ example: '/old-page' })
  @Transform(trimmed)
  @Matches(/^\/[^\s?#]{1,200}$/, { message: 'An old link starts with / (e.g. /old-page).' })
  from: string;

  @ApiProperty({ example: '/products/new-page' })
  @Transform(trimmed)
  @Matches(/^(\/[^\s]{0,300}|https:\/\/\S{1,300})$/, {
    message: 'A new link starts with / or https://',
  })
  to: string;
}

export class SeoSettingsDto implements SeoSettings {
  @ApiProperty({ maxLength: 70 })
  @Transform(trimmed)
  @IsString()
  @MaxLength(70)
  title: string;

  @ApiProperty({ maxLength: 160 })
  @Transform(trimmed)
  @IsString()
  @MaxLength(160)
  description: string;

  @ApiProperty({ maxLength: 300 })
  @Transform(trimmed)
  @IsString()
  @MaxLength(300)
  keywords: string;

  @ApiProperty()
  @Transform(trimmed)
  @Matches(/^[A-Za-z0-9_-]{0,100}$/, { message: 'Paste only the code from the Google meta tag.' })
  googleVerification: string;

  @ApiProperty()
  @Transform(trimmed)
  @Matches(/^[A-Za-z0-9_-]{0,100}$/, { message: 'Paste only the code from the Bing meta tag.' })
  bingVerification: string;

  @ApiProperty({ example: 'https://example.com/share.jpg' })
  @Transform(trimmed)
  @Matches(/^(|https:\/\/\S{1,500})$/, { message: 'The share image link must start with https://' })
  shareImage: string;

  @ApiProperty()
  @IsBoolean()
  schemaOrganization: boolean;

  @ApiProperty()
  @IsBoolean()
  schemaProduct: boolean;

  @ApiProperty()
  @IsBoolean()
  schemaBreadcrumb: boolean;

  @ApiProperty({ type: [SeoRedirectDto] })
  @IsArray()
  @ArrayMaxSize(300)
  @ValidateNested({ each: true })
  @Type(() => SeoRedirectDto)
  redirects: SeoRedirectDto[];
}

/** Settings → Payments & quick notes (order panel). */
export class PanelSettingsDto implements PanelSettings {
  @ApiProperty({ example: '01711000000', description: 'bKash / Nagad number, blank = not set' })
  @Transform(({ value }) => (typeof value === 'string' ? value.replace(/[^0-9]/g, '') : value))
  @IsString()
  @Matches(/^(|01[3-9][0-9]{8})$/, { message: 'Enter an 11-digit mobile number starting with 01.' })
  payNumber: string;

  @ApiProperty({ description: 'Placeholders: {name} {order} {amount} {due} {number}' })
  @IsString()
  @MaxLength(1000, { message: 'The advance message is at most 1000 characters.' })
  advanceMessage: string;

  @ApiProperty({ type: [String], maxItems: 30 })
  @Transform(({ value }) =>
    Array.isArray(value)
      ? value.map((v) => (typeof v === 'string' ? v.trim() : v)).filter((v) => v !== '')
      : value,
  )
  @IsArray()
  @ArrayMaxSize(30, { message: 'Keep at most 30 quick notes.' })
  @IsString({ each: true })
  @MaxLength(120, { each: true, message: 'Each quick note is at most 120 characters.' })
  quickNotes: string[];

  @ApiProperty({ description: 'Printed at the bottom of invoices ("" = the thank-you line)' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(300, { message: 'The invoice note is at most 300 characters.' })
  invoiceNote: string;
}
