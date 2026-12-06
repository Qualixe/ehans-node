import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { REVIEW_LIMITS, REVIEW_SORTS, type ReviewInput, type ReviewSort } from '@ehans/shared';
import { Transform, Type } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const blankToNull = ({ value }: { value: unknown }) => {
  const v = typeof value === 'string' ? value.trim() : value;
  return v === '' ? null : v;
};

export class ProductReviewsQueryDto {
  @ApiPropertyOptional({ enum: REVIEW_SORTS })
  @IsOptional()
  @IsIn(REVIEW_SORTS)
  sort?: ReviewSort;

  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  page?: number;
}

/** The storefront "Write a review" popup. */
export class ReviewInputDto implements ReviewInput {
  @ApiProperty({ minimum: 1, maximum: 5 })
  @Type(() => Number)
  @IsInt({ message: 'Please choose a star rating.' })
  @Min(1, { message: 'Please choose a star rating.' })
  @Max(5, { message: 'Please choose a star rating.' })
  rating: number;

  @ApiPropertyOptional({ maxLength: REVIEW_LIMITS.title, nullable: true })
  @Transform(blankToNull)
  @IsOptional()
  @IsString()
  @MaxLength(REVIEW_LIMITS.title, {
    message: `Please keep the title under ${REVIEW_LIMITS.title} characters.`,
  })
  title?: string | null;

  @ApiProperty({ maxLength: REVIEW_LIMITS.body })
  @Transform(trim)
  @IsString()
  @MinLength(3, { message: 'Please write your review.' })
  @MaxLength(REVIEW_LIMITS.body, {
    message: `Please keep the review under ${REVIEW_LIMITS.body} characters.`,
  })
  body: string;

  @ApiProperty({ maxLength: REVIEW_LIMITS.name })
  @Transform(trim)
  @IsString()
  @MinLength(2, { message: 'Please enter your name.' })
  @MaxLength(REVIEW_LIMITS.name)
  name: string;

  @ApiPropertyOptional({ maxLength: REVIEW_LIMITS.email, nullable: true })
  @Transform(blankToNull)
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsEmail({}, { message: 'Please enter a valid email, or leave it empty.' })
  @MaxLength(REVIEW_LIMITS.email)
  email?: string | null;
}
