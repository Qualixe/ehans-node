import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  BKASH_MODES,
  type BkashCallbackRequest,
  type BkashMode,
  type BkashSettingsInput,
  MANUAL_ACCOUNT_KINDS,
  type ManualAccountKind,
  type ManualPaymentSettings,
  type ManualWallet,
  type NagadCallbackRequest,
  type NagadSettingsInput,
  type SslcommerzCallbackRequest,
  type SslcommerzSettingsInput,
} from '@ehans/shared';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class BkashSettingsDto implements BkashSettingsInput {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty({ enum: Object.keys(BKASH_MODES) })
  @IsIn(Object.keys(BKASH_MODES))
  mode: BkashMode;

  @ApiProperty({ description: 'bKash merchant username (from bKash)' })
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  username: string;

  @ApiPropertyOptional({ description: 'Empty keeps the saved value' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  password?: string | null;

  @ApiPropertyOptional({ description: 'Empty keeps the saved value' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  appKey?: string | null;

  @ApiPropertyOptional({ description: 'Empty keeps the saved value' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  appSecret?: string | null;
}

/** What bKash put on the return URL (forwarded by the storefront's callback page). */
export class BkashCallbackDto implements BkashCallbackRequest {
  @ApiProperty()
  @Matches(/^[A-Za-z0-9_-]{4,80}$/, { message: 'Unknown bKash payment.' })
  paymentID: string;

  @ApiProperty({ example: 'success' })
  @IsString()
  @MaxLength(20)
  status: string;
}

export class NagadSettingsDto implements NagadSettingsInput {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty({ enum: Object.keys(BKASH_MODES) })
  @IsIn(Object.keys(BKASH_MODES))
  mode: BkashMode;

  @ApiProperty({ description: 'Nagad merchant ID' })
  @Transform(trim)
  @IsString()
  @MaxLength(40)
  merchantId: string;

  @ApiProperty({ description: "The merchant's Nagad account number" })
  @Transform(trim)
  @IsString()
  @MaxLength(20)
  merchantNumber: string;

  @ApiPropertyOptional({ description: 'Empty keeps the saved value' })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  privateKey?: string | null;

  @ApiPropertyOptional({ description: 'Empty keeps the saved value' })
  @IsOptional()
  @IsString()
  @MaxLength(3000)
  publicKey?: string | null;
}

export class SslcommerzSettingsDto implements SslcommerzSettingsInput {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty({ enum: Object.keys(BKASH_MODES) })
  @IsIn(Object.keys(BKASH_MODES))
  mode: BkashMode;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MaxLength(80)
  storeId: string;

  @ApiPropertyOptional({ description: 'Empty keeps the saved value' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  storePassword?: string | null;
}

/** What Nagad put on the return URL (forwarded by the storefront's callback page). */
export class NagadCallbackDto implements NagadCallbackRequest {
  @ApiProperty()
  @Matches(/^[A-Za-z0-9_-]{4,80}$/, { message: 'Unknown Nagad payment.' })
  paymentRefId: string;

  @ApiProperty({ example: 'Success' })
  @IsString()
  @MaxLength(20)
  status: string;
}

/** What SSLCommerz posted back (forwarded by the storefront's callback page). */
export class SslcommerzCallbackDto implements SslcommerzCallbackRequest {
  @ApiProperty({ description: 'Our order number' })
  @Matches(/^[A-Z0-9]{6,20}$/, { message: 'Unknown payment.' })
  tranId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[A-Za-z0-9_-]{4,80}$/, { message: 'Unknown payment.' })
  valId?: string | null;

  @ApiProperty({ example: 'success' })
  @IsString()
  @MaxLength(20)
  status: string;
}

/** One Send Money wallet (bKash or Nagad): on/off, the number shoppers send to, its kind. */
export class ManualWalletDto implements ManualWallet {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty({ example: '01XXXXXXXXX', description: 'Required when switched on' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.replace(/[\s-]/g, '').replace(/^\+?88/, '') : value,
  )
  @IsString()
  @ValidateIf((o: ManualWalletDto) => o.enabled || o.number !== '')
  @Matches(/^01[3-9]\d{8}$/, { message: 'Enter the wallet number as 01XXXXXXXXX.' })
  number: string;

  @ApiProperty({ enum: Object.keys(MANUAL_ACCOUNT_KINDS) })
  @IsIn(Object.keys(MANUAL_ACCOUNT_KINDS))
  kind: ManualAccountKind;
}

/** Settings → Payments → Send Money. */
export class ManualPaymentSettingsDto implements ManualPaymentSettings {
  @ApiProperty({ type: ManualWalletDto })
  @ValidateNested()
  @Type(() => ManualWalletDto)
  bkash: ManualWalletDto;

  @ApiProperty({ type: ManualWalletDto })
  @ValidateNested()
  @Type(() => ManualWalletDto)
  nagad: ManualWalletDto;
}
