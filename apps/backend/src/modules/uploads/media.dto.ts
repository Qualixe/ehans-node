import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  MEDIA_KIND_FILTERS,
  MEDIA_SIZE_FILTERS,
  MEDIA_SORTS,
  MEDIA_USAGE_FILTERS,
  type MediaSizeFilter,
  type MediaKindFilter,
  type MediaSort,
  type MediaUsageFilter,
} from '@ehans/shared';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/** Content → Files list (also the pickers in the product form). */
export class MediaQueryDto {
  @ApiPropertyOptional({ maxLength: 80 })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  q?: string;

  @ApiPropertyOptional({ enum: MEDIA_KIND_FILTERS })
  @IsOptional()
  @IsIn(MEDIA_KIND_FILTERS)
  kind?: MediaKindFilter;

  @ApiPropertyOptional({ enum: MEDIA_USAGE_FILTERS })
  @IsOptional()
  @IsIn(MEDIA_USAGE_FILTERS)
  usage?: MediaUsageFilter;

  @ApiPropertyOptional({ enum: MEDIA_SIZE_FILTERS })
  @IsOptional()
  @IsIn(MEDIA_SIZE_FILTERS)
  size?: MediaSizeFilter;

  @ApiPropertyOptional({ enum: MEDIA_SORTS })
  @IsOptional()
  @IsIn(MEDIA_SORTS)
  sort?: MediaSort;

  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100_000)
  page?: number;
}

export class MediaIdParamDto {
  @IsUUID()
  id: string;
}

export class MediaUpdateDto {
  @ApiPropertyOptional({ maxLength: 200 })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @ApiPropertyOptional({ maxLength: 200, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  alt?: string | null;
}

export class MediaDeleteDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true })
  ids: string[];
}
