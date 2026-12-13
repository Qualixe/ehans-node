import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  LANDING_LIMITS,
  LANDING_SLUG,
  LANDING_STATUSES,
  type LandingFaq,
  type LandingStatus,
} from '@ehans/shared';
import { Transform, plainToInstance } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsUrl,
  Max,
  Min,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const blankToNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value;
/** Blank = null; "1,250" = 1250 (multipart sends text). */
const money = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const v = value.replace(/[,\s৳]/g, '');
  return v === '' ? null : Number(v);
};
const flag = ({ value }: { value: unknown }) => value === true || value === '1' || value === 'true';
/** Multipart sends lists as JSON text. */
const json = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return value;
  }
};

export class LandingFaqDto implements LandingFaq {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Every FAQ needs a question.' })
  @MaxLength(LANDING_LIMITS.question)
  question: string;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Every FAQ needs an answer.' })
  @MaxLength(LANDING_LIMITS.answer)
  answer: string;
}

/** Create / edit a landing page (multipart: these fields + an optional `heroImage` file). */
export class LandingPageDto {
  @ApiProperty({ example: 'Fridge cover — Eid ad' })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Enter a page title.' })
  @MaxLength(120)
  title: string;

  @ApiProperty({ example: 'fridge-cover-eid' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsString()
  @Matches(LANDING_SLUG, {
    message: 'The page address may use small letters, numbers and dashes (fridge-cover-eid).',
  })
  @MaxLength(80)
  slug: string;

  @ApiProperty()
  @IsUUID('all', { message: 'Choose the product to sell.' })
  productId: string;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Enter the headline.' })
  @MaxLength(200)
  headline: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(400)
  subheadline: string | null;

  @ApiPropertyOptional({ nullable: true, description: 'HTML, sanitized by the API' })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(50_000)
  bodyHtml: string | null;

  @ApiProperty({ type: [String], description: 'JSON array in multipart' })
  @Transform(json)
  @IsArray()
  @ArrayMaxSize(LANDING_LIMITS.highlights, {
    message: `At most ${LANDING_LIMITS.highlights} highlights.`,
  })
  @IsString({ each: true })
  @MaxLength(LANDING_LIMITS.highlight, {
    each: true,
    message: `Highlights are at most ${LANDING_LIMITS.highlight} characters.`,
  })
  highlights: string[];

  @ApiProperty({ type: [LandingFaqDto], description: 'JSON array in multipart' })
  // parsed from JSON text, then made LandingFaqDto instances so each one is validated
  @Transform(({ value }: { value: unknown }) => {
    const parsed = json({ value });
    return Array.isArray(parsed) ? plainToInstance(LandingFaqDto, parsed as object[]) : parsed;
  })
  @IsArray()
  @ArrayMaxSize(LANDING_LIMITS.faqs, { message: `At most ${LANDING_LIMITS.faqs} FAQs.` })
  @ValidateNested({ each: true })
  faqs: LandingFaqDto[];

  @ApiProperty({ example: 'এখনই অর্ডার করুন' })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Enter the order button text.' })
  @MaxLength(60)
  ctaText: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(320)
  metaDescription: string | null;

  @ApiProperty({ enum: LANDING_STATUSES })
  @IsIn([...LANDING_STATUSES], { message: 'Choose Live, Draft or Paused.' })
  status: LandingStatus;

  @ApiPropertyOptional({ nullable: true, description: 'Offer price (taka); blank = catalog price' })
  @IsOptional()
  @Transform(money)
  @IsInt({ message: 'The offer price is whole taka.' })
  @Min(1, { message: 'The offer price must be at least ৳1.' })
  @Max(10_000_000)
  offerPrice: number | null;

  @ApiPropertyOptional({ nullable: true, description: 'Struck-through regular price' })
  @IsOptional()
  @Transform(money)
  @IsInt({ message: 'The regular price is whole taka.' })
  @Min(1, { message: 'The regular price must be at least ৳1.' })
  @Max(10_000_000)
  regularPrice: number | null;

  @ApiPropertyOptional({ nullable: true, example: 'Free delivery today only' })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(160)
  offerText: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(blankToNull)
  @IsUUID('all', { message: 'Choose the upsell product again.' })
  upsellProductId: string | null;

  @ApiPropertyOptional({ nullable: true, example: 'https://youtu.be/abc123' })
  @IsOptional()
  @Transform(blankToNull)
  @IsUrl(
    { protocols: ['https'], require_protocol: true },
    { message: 'The video link starts with https:// (YouTube or Facebook).' },
  )
  @MaxLength(300)
  videoUrl: string | null;

  @ApiProperty()
  @Transform(flag)
  @IsBoolean()
  showCountdown: boolean;

  @ApiProperty()
  @Transform(flag)
  @IsBoolean()
  showReviews: boolean;

  @ApiProperty()
  @Transform(flag)
  @IsBoolean()
  showWhatsapp: boolean;

  @ApiPropertyOptional({
    description: "1 = the product's Bundle & Save offers instead of one price",
  })
  @IsOptional()
  @Transform(flag)
  @IsBoolean()
  showBundles: boolean = false;

  @ApiPropertyOptional({
    description: 'JSON object in multipart: pack size → text under that pack ({"2":"৳740/Pcs"})',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    const parsed = typeof value === 'string' ? json({ value }) : value;
    return parsed === undefined || parsed === null || parsed === '' ? undefined : parsed;
  })
  @IsObject({ message: 'Package texts must be a list of pack sizes and texts.' })
  packNotes?: Record<string, string>;

  @ApiPropertyOptional({
    nullable: true,
    description:
      "The admin's own HTML page (raw; shown in a sandboxed frame). Must contain [checkout].",
  })
  @IsOptional()
  @Transform(blankToNull)
  @IsString()
  @MaxLength(LANDING_LIMITS.customHtml, { message: 'The HTML page is too big (5 MB at most).' })
  customHtml: string | null = null;

  @ApiPropertyOptional({ description: '1 = remove the hero image (use the product photo)' })
  @IsOptional()
  @Transform(flag)
  @IsBoolean()
  removeHeroImage?: boolean;
}

export class LandingIdParamDto {
  @ApiProperty()
  @IsUUID()
  id: string;
}

export class LandingSlugParamDto {
  @ApiProperty({ example: 'fridge-cover-eid' })
  @Matches(LANDING_SLUG)
  @MaxLength(80)
  slug: string;
}

export class LandingStatusDto {
  @ApiProperty({ enum: LANDING_STATUSES })
  @IsIn([...LANDING_STATUSES], { message: 'Choose Live, Draft or Paused.' })
  status: LandingStatus;
}
