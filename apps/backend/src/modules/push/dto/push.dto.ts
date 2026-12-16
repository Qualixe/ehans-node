import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { PushSettingsInput } from '@ehans/shared';
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

/** A phone's Firebase Cloud Messaging token. */
export class PushTokenDto {
  @ApiProperty({ maxLength: 512 })
  @IsString()
  @MinLength(20)
  @MaxLength(512)
  token!: string;

  @ApiPropertyOptional({ enum: ['android'], default: 'android' })
  @IsOptional()
  @IsIn(['android'])
  platform?: 'android';
}

export class PushSettingsDto implements PushSettingsInput {
  @ApiProperty({ description: 'The service account JSON file Firebase downloads' })
  @IsString()
  @MinLength(100, { message: 'Paste the whole JSON key file.' })
  @MaxLength(10_000)
  serviceAccount!: string;
}
