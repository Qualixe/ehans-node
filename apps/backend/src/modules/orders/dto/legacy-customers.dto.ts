import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { LEGACY_IMPORT_CHUNK, LEGACY_ORDERS_MAX, type LegacyCustomerInput } from '@ehans/shared';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsISO8601,
  IsOptional,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

/** One mobile number of the old website (the browser normalised it from the CSV). */
export class LegacyCustomerDto implements LegacyCustomerInput {
  @ApiProperty({ example: '01712345678' })
  @Matches(/^01[3-9]\d{8}$/)
  phone: string;

  @ApiProperty({ minimum: 1, maximum: LEGACY_ORDERS_MAX })
  @IsInt()
  @Min(1)
  @Max(LEGACY_ORDERS_MAX)
  orders: number;

  @ApiPropertyOptional({ description: 'ISO time of its newest row in the file' })
  @IsOptional()
  @IsISO8601({ strict: true })
  lastSeen?: string | null;
}

/** One batch of an import (numbers are unique inside a file; a batch holds part of it). */
export class LegacyImportDto {
  @ApiProperty({ type: [LegacyCustomerDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(LEGACY_IMPORT_CHUNK)
  @ValidateNested({ each: true })
  @Type(() => LegacyCustomerDto)
  rows: LegacyCustomerDto[];
}
