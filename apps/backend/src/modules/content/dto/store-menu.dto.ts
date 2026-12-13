import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  CONTENT_HREF,
  MENU_LIMITS,
  type MenuGroup,
  type MenuLink,
  type StoreMenu,
} from '@ehans/shared';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const blankToNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' && !value.trim() ? null : value;
/** Uploaded through the admin, or a file the shop launched with. */
const IMAGE_PATH = /^\/(uploads\/home|assets)\/[\w./-]+$/;
const HREF_MESSAGE = 'Menu links start with / (a page of the store) or https://.';

export class MenuLinkDto implements MenuLink {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Every menu link needs a name.' })
  @MaxLength(MENU_LIMITS.label)
  label: string;

  @ApiProperty({ example: '/collections/baby-care' })
  @Transform(trim)
  @Matches(CONTENT_HREF, { message: HREF_MESSAGE })
  @MaxLength(300)
  href: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(blankToNull)
  @Matches(IMAGE_PATH, { message: 'Upload the menu picture again.' })
  image?: string | null;
}

export class MenuGroupDto implements MenuGroup {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Every category group needs a name.' })
  @MaxLength(MENU_LIMITS.label)
  title: string;

  @ApiProperty()
  @Transform(trim)
  @Matches(CONTENT_HREF, { message: HREF_MESSAGE })
  @MaxLength(300)
  href: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(blankToNull)
  @Matches(IMAGE_PATH, { message: 'Upload the group picture again.' })
  image: string | null = null;

  @ApiProperty({ type: [MenuLinkDto] })
  @IsArray()
  @ArrayMaxSize(MENU_LIMITS.links, {
    message: `At most ${MENU_LIMITS.links} sub-categories per group.`,
  })
  @ValidateNested({ each: true })
  @Type(() => MenuLinkDto)
  links: MenuLinkDto[];
}

/** Search texts: trimmed, empty ones dropped. */
const texts = ({ value }: { value: unknown }) =>
  Array.isArray(value)
    ? value.map((v) => (typeof v === 'string' ? v.trim() : v)).filter((v) => v !== '')
    : value;

export class StoreMenuDto implements StoreMenu {
  @ApiProperty({ type: [MenuLinkDto] })
  @IsArray()
  @ArrayMaxSize(MENU_LIMITS.headerLinks, {
    message: `At most ${MENU_LIMITS.headerLinks} header links.`,
  })
  @ValidateNested({ each: true })
  @Type(() => MenuLinkDto)
  headerLinks: MenuLinkDto[];

  @ApiProperty({ type: [MenuGroupDto] })
  @IsArray()
  @ArrayMaxSize(MENU_LIMITS.groups, { message: `At most ${MENU_LIMITS.groups} category groups.` })
  @ValidateNested({ each: true })
  @Type(() => MenuGroupDto)
  groups: MenuGroupDto[];

  @ApiProperty({ type: [String] })
  @ArrayMaxSize(MENU_LIMITS.searchHints, {
    message: `At most ${MENU_LIMITS.searchHints} search box texts.`,
  })
  @Transform(texts)
  @IsArray()
  @IsString({ each: true })
  @MaxLength(MENU_LIMITS.label, {
    each: true,
    message: `Search box texts are at most ${MENU_LIMITS.label} characters each.`,
  })
  searchHints: string[];

  @ApiProperty({ type: [String] })
  @ArrayMaxSize(MENU_LIMITS.popularSearches, {
    message: `At most ${MENU_LIMITS.popularSearches} popular searches.`,
  })
  @Transform(texts)
  @IsArray()
  @IsString({ each: true })
  @MaxLength(MENU_LIMITS.label, {
    each: true,
    message: `Popular searches are at most ${MENU_LIMITS.label} characters each.`,
  })
  popularSearches: string[];

  @ApiProperty({ type: [MenuLinkDto] })
  @IsArray()
  @ArrayMaxSize(MENU_LIMITS.searchCategories, {
    message: `At most ${MENU_LIMITS.searchCategories} search categories.`,
  })
  @ValidateNested({ each: true })
  @Type(() => MenuLinkDto)
  searchCategories: MenuLinkDto[];
}
