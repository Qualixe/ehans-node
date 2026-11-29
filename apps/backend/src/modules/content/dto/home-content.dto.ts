import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  CONTENT_HREF,
  FOOTER_LIMITS,
  type FooterColumn,
  type FooterContent,
  type FooterLink,
  type GridBanner,
  HOME_LIMITS,
  type HeroSlide,
  type HomeContent,
} from '@ehans/shared';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
/** Uploaded through the admin, or a file the shop launched with. */
const IMAGE_PATH = /^\/(uploads\/home|assets)\/[\w./-]+$/;
const HREF_MESSAGE = 'Links start with / (a page of the store) or https://.';

export class HeroSlideDto implements HeroSlide {
  @ApiProperty()
  @Matches(IMAGE_PATH, { message: 'Upload the slide image.' })
  desktop: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Matches(IMAGE_PATH)
  mobile: string | null;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  heading: string;

  @ApiProperty({ example: '/collections' })
  @Transform(trim)
  @Matches(CONTENT_HREF, { message: HREF_MESSAGE })
  @MaxLength(300)
  href: string;
}

export class GridBannerDto implements GridBanner {
  @ApiProperty()
  @Matches(IMAGE_PATH, { message: 'Upload the banner image.' })
  desktop: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Matches(IMAGE_PATH)
  mobile: string | null;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Every banner needs a title.' })
  @MaxLength(80)
  title: string;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  text: string;

  @ApiProperty()
  @Transform(trim)
  @Matches(CONTENT_HREF, { message: HREF_MESSAGE })
  @MaxLength(300)
  href: string;
}

export class FeaturedDto {
  @ApiProperty({ example: 'trendy-items' })
  @IsString()
  @MinLength(1, { message: 'Choose the featured collection.' })
  @MaxLength(140)
  collection: string;

  @ApiProperty({ example: 'Trending Items' })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Enter the section title.' })
  @MaxLength(80)
  title: string;
}

export class HomeContentDto implements HomeContent {
  @ApiProperty({ type: [HeroSlideDto] })
  @IsArray()
  @ArrayMinSize(1, { message: 'Keep at least one hero slide.' })
  @ArrayMaxSize(HOME_LIMITS.heroSlides, { message: `At most ${HOME_LIMITS.heroSlides} slides.` })
  @ValidateNested({ each: true })
  @Type(() => HeroSlideDto)
  heroSlides: HeroSlideDto[];

  @ApiProperty({ type: [GridBannerDto] })
  @IsArray()
  @ArrayMaxSize(HOME_LIMITS.gridBanners, { message: `At most ${HOME_LIMITS.gridBanners} banners.` })
  @ValidateNested({ each: true })
  @Type(() => GridBannerDto)
  gridBanners: GridBannerDto[];

  @ApiProperty({ type: FeaturedDto })
  @ValidateNested()
  @Type(() => FeaturedDto)
  featured: FeaturedDto;
}

export class FooterLinkDto implements FooterLink {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Every footer link needs a label.' })
  @MaxLength(FOOTER_LIMITS.label)
  label: string;

  @ApiProperty()
  @Transform(trim)
  @Matches(CONTENT_HREF, { message: HREF_MESSAGE })
  @MaxLength(300)
  href: string;
}

export class FooterColumnDto implements FooterColumn {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Every column needs a title.' })
  @MaxLength(40)
  title: string;

  @ApiProperty({ type: [FooterLinkDto] })
  @IsArray()
  @ArrayMaxSize(FOOTER_LIMITS.links, {
    message: `At most ${FOOTER_LIMITS.links} links per column.`,
  })
  @ValidateNested({ each: true })
  @Type(() => FooterLinkDto)
  links: FooterLinkDto[];
}

export class FooterDto implements FooterContent {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MaxLength(400)
  aboutText: string;

  @ApiProperty({ type: [FooterColumnDto] })
  @IsArray()
  @ArrayMinSize(3)
  @ArrayMaxSize(3)
  @ValidateNested({ each: true })
  @Type(() => FooterColumnDto)
  columns: [FooterColumnDto, FooterColumnDto, FooterColumnDto];
}
