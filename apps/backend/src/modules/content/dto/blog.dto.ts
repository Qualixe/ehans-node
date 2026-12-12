import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  BLOG_CATEGORY_KEYS,
  BLOG_LIMITS,
  BLOG_SLUG,
  type BlogCategory,
  type BlogCommentInput,
  type CommentFilter,
} from '@ehans/shared';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const flag = ({ value }: { value: unknown }) => value === true || value === '1' || value === 'true';
const blankToNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value;
/** Multipart sends lists as JSON text. */
const jsonList = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return value;
  }
};

/** Content → Blog posts (multipart: these fields + an optional `coverImage` file). */
export class BlogPostDto {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(3, { message: 'Enter the title.' })
  @MaxLength(200)
  title: string;

  @ApiProperty({ example: 'kitchen-cleaning-tips' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsString()
  @Matches(BLOG_SLUG, {
    message: 'The address may use small letters, numbers and dashes (kitchen-cleaning-tips).',
  })
  @MaxLength(120)
  slug: string;

  @ApiProperty({ enum: BLOG_CATEGORY_KEYS })
  @IsIn(BLOG_CATEGORY_KEYS, { message: 'Choose a category.' })
  category: BlogCategory;

  @ApiProperty({ maxLength: 400 })
  @Transform(trim)
  @IsString()
  @MinLength(10, { message: 'Write a short summary (shown on the blog page).' })
  @MaxLength(400)
  excerpt: string;

  @ApiProperty({ description: 'HTML, sanitized by the API' })
  @IsString()
  @MaxLength(200_000)
  bodyHtml: string;

  @ApiProperty({ type: [String], description: 'JSON array in multipart' })
  @Transform(jsonList)
  @IsArray()
  @ArrayMaxSize(BLOG_LIMITS.highlights, {
    message: `At most ${BLOG_LIMITS.highlights} highlights.`,
  })
  @IsString({ each: true })
  @MaxLength(BLOG_LIMITS.highlight, { each: true })
  highlights: string[];

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(blankToNull)
  @IsUUID('all', { message: 'Choose a product from the list.' })
  productId: string | null;

  @ApiProperty()
  @Transform(flag)
  @IsBoolean()
  isFeatured: boolean;

  @ApiProperty({ description: 'false = draft' })
  @Transform(flag)
  @IsBoolean()
  published: boolean;

  @ApiPropertyOptional({ description: '1 = remove the cover image' })
  @IsOptional()
  @Transform(flag)
  @IsBoolean()
  removeCover?: boolean;
}

/** A picture pasted into the editor from another site. */
export class BlogImageUrlDto {
  @ApiProperty({ example: 'https://example.com/picture.jpg', maxLength: 2000 })
  @IsString()
  @MaxLength(2000)
  url: string;
}

export class BlogCommentDto implements BlogCommentInput {
  @ApiProperty({ maxLength: 100 })
  @Transform(trim)
  @IsString()
  @MinLength(2, { message: 'Please enter your name.' })
  @MaxLength(100)
  name: string;

  @ApiProperty({ maxLength: BLOG_LIMITS.comment })
  @Transform(trim)
  @IsString()
  @MinLength(3, { message: 'Please write a comment.' })
  @MaxLength(BLOG_LIMITS.comment, {
    message: `Please keep it under ${BLOG_LIMITS.comment} characters.`,
  })
  body: string;
}

export class CommentsQueryDto {
  @ApiPropertyOptional({ enum: ['pending', 'approved', 'all'] })
  @IsOptional()
  @IsIn(['pending', 'approved', 'all'])
  filter?: CommentFilter;

  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_000)
  page?: number;
}

export class CommentApproveDto {
  @ApiProperty()
  @IsBoolean()
  approved: boolean;
}

export class BlogSlugParamDto {
  @ApiProperty({ example: 'kitchen-cleaning-tips' })
  @Matches(BLOG_SLUG)
  @MaxLength(120)
  slug: string;
}

export class BlogIdParamDto {
  @ApiProperty()
  @IsUUID()
  id: string;
}
