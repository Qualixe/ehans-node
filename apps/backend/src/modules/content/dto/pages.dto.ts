import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PAGE_SLUG, type PageInput } from '@ehans/shared';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class PageDto implements PageInput {
  @ApiProperty({ example: 'Shipping & Delivery' })
  @Transform(trim)
  @IsString()
  @MinLength(2, { message: 'Enter the page title.' })
  @MaxLength(120)
  title: string;

  @ApiProperty({ example: 'shipping' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsString()
  @Matches(PAGE_SLUG, {
    message: 'The address may use small letters, numbers and dashes (cash-on-delivery).',
  })
  @MaxLength(80)
  slug: string;

  @ApiProperty({ description: 'HTML, sanitized by the API' })
  @IsString()
  @MinLength(1, { message: 'Write the page text.' })
  @MaxLength(100_000)
  bodyHtml: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || null : value))
  @IsString()
  @MaxLength(320)
  metaDescription: string | null;

  @ApiProperty()
  @IsBoolean()
  isActive: boolean;
}
