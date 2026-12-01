import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  BKASH_MODES,
  type BkashCallbackRequest,
  type BkashMode,
  type BkashSettingsInput,
} from '@ehans/shared';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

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
