import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  type AdminBundleInput,
  type AdminProductInput,
  type AdminProductOption,
  type AdminVariantInput,
  BUMP_NOTE_MAX,
  BUMP_PERCENT_BOUNDS,
  POST_OFFER_PERCENT_BOUNDS,
  MAX_BUNDLE_PIECES,
  MAX_BUNDLES,
  PRODUCT_FAQ_SOURCES,
  PRODUCT_OPTION_DISPLAYS,
  type ProductOptionDisplay,
  type ProductFaqSource,
  type ProductFaq,
} from '@ehans/shared';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  Matches,
  MinLength,
  ValidateNested,
} from 'class-validator';

const MONEY_MAX = 10_000_000;

export class ProductFaqDto implements ProductFaq {
  @IsString()
  @MinLength(1, { message: 'Each FAQ needs a question.' })
  @MaxLength(300)
  question: string;

  @IsString()
  @MinLength(1, { message: 'Each FAQ needs an answer.' })
  @MaxLength(2000)
  answer: string;
}

export class ProductOptionDto implements AdminProductOption {
  @IsString()
  @MinLength(1, { message: 'Each option needs a name.' })
  @MaxLength(60)
  name: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Each option needs at least one value.' })
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MinLength(1, { each: true, message: 'Option values cannot be empty.' })
  @MaxLength(100, { each: true })
  values: string[];

  @ApiPropertyOptional({ enum: PRODUCT_OPTION_DISPLAYS, default: 'buttons' })
  @IsOptional()
  @IsIn(PRODUCT_OPTION_DISPLAYS, { message: 'Pick how the option is shown.' })
  display?: ProductOptionDisplay;

  @ApiPropertyOptional({ example: { Red: '#e5484d' }, description: 'value → "#rrggbb"' })
  @IsOptional()
  @IsObject()
  colors?: Record<string, string>;
}

export class ProductVariantDto implements AdminVariantInput {
  @IsOptional()
  @IsUUID()
  id?: string | null;

  @IsArray()
  @ArrayMaxSize(3)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  options: string[];

  @IsInt({ message: 'Every variant needs a price.' })
  @Min(0)
  @Max(MONEY_MAX)
  price: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MONEY_MAX)
  compareAtPrice: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MONEY_MAX)
  costPerItem: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  sku: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  barcode: string | null;

  @IsInt({ message: 'Every variant needs a stock quantity.' })
  @Min(0)
  @Max(1_000_000)
  stock: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  weightGrams: number | null;

  @IsOptional()
  @IsUUID()
  imageId: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  imagePath?: string | null;
}

/** One "Bundle offers" card: prices for all the pieces, in taka. */
export class ProductBundleInputDto implements AdminBundleInput {
  @IsString()
  @MaxLength(80)
  title: string;

  @IsInt({ message: 'Every bundle needs a number of pieces.' })
  @Min(1, { message: 'A bundle needs at least 1 piece.' })
  @Max(MAX_BUNDLE_PIECES, {
    message: `A bundle can have at most ${MAX_BUNDLE_PIECES} pieces.`,
  })
  quantity: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MONEY_MAX)
  compareAtPrice: number | null;

  @IsInt({ message: 'Every bundle needs a sale price.' })
  @Min(1, { message: 'Every bundle needs a sale price.' })
  @Max(MONEY_MAX)
  price: number;

  @IsInt({ message: 'Add the buying cost for every bundle.' })
  @Min(1, { message: 'Add the buying cost for every bundle.' })
  @Max(MONEY_MAX)
  cost: number;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  badge: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  perPieceText: string | null;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Package picture: a product photo or a file in Content → Files',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Matches(/^\/(uploads|assets)\/[\w./-]+$/, {
    message: "A bundle picture must be one of the shop's images.",
  })
  image: string | null = null;

  @IsBoolean()
  freeDelivery: boolean;

  @IsBoolean()
  isDefault: boolean;
}

/** glowy ProductRequest (beauty-shop fields left out). */
/** One product video and its cover picture (paths returned by the upload endpoints). */
export class ProductVideoInputDto {
  @IsString()
  @MaxLength(120)
  src: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  poster: string | null = null;
}

export class ProductInputDto implements AdminProductInput {
  @IsString()
  @MinLength(1, { message: 'The title field is required.' })
  @MaxLength(200)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(220)
  slug: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  sku: string | null;

  @IsUUID('all', { message: 'Choose a category.' })
  categoryId: string;

  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('all', { each: true })
  collectionIds: string[];

  @IsOptional()
  @IsString()
  @MaxLength(100)
  brand: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  productType: string | null;

  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  tags: string[];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  shortDescription: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(30_000)
  description: string | null;

  @IsBoolean()
  isActive: boolean;

  @IsBoolean()
  isFeatured: boolean;

  @ApiProperty({ description: 'Show the Bundle & Save tiers on the product page' })
  @IsBoolean()
  bundlesEnabled: boolean;

  @ApiProperty({ description: 'Show the variant dropdown on the product page' })
  @IsBoolean()
  variantPickerEnabled: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  metaTitle: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(320)
  metaDescription: string | null;

  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('all', { each: true })
  imageOrder: string[];

  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('all', { each: true })
  removeImages: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  libraryImages: string[] = [];

  @IsArray()
  @ArrayMaxSize(3, { message: 'A product can have at most 3 options.' })
  @ValidateNested({ each: true })
  @Type(() => ProductOptionDto)
  options: ProductOptionDto[];

  @IsArray()
  @ArrayMinSize(1, { message: 'Add at least one variant.' })
  @ArrayMaxSize(100, { message: 'A product can have at most 100 variants.' })
  @ValidateNested({ each: true })
  @Type(() => ProductVariantDto)
  variants: ProductVariantDto[];

  @IsArray()
  @ArrayMaxSize(6, { message: 'Pick at most 6 “Buy it with” products.' })
  @IsUUID('all', { each: true })
  buyWithIds: string[];

  @IsArray()
  @ArrayMaxSize(6, { message: 'Pick at most 6 “Complete your …” products.' })
  @IsUUID('all', { each: true })
  upsellIds: string[];

  @IsOptional()
  @IsUUID('all', { message: 'Pick the checkout offer product again.' })
  checkoutOfferId: string | null;

  @IsOptional()
  @IsInt({ message: 'The checkout offer discount is a whole percent.' })
  @Min(BUMP_PERCENT_BOUNDS.min, {
    message: `The checkout offer discount is ${BUMP_PERCENT_BOUNDS.min}–${BUMP_PERCENT_BOUNDS.max}%.`,
  })
  @Max(BUMP_PERCENT_BOUNDS.max, {
    message: `The checkout offer discount is ${BUMP_PERCENT_BOUNDS.min}–${BUMP_PERCENT_BOUNDS.max}%.`,
  })
  checkoutOfferPercent?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(BUMP_NOTE_MAX, {
    message: `The text under the checkout offer is at most ${BUMP_NOTE_MAX} characters.`,
  })
  checkoutOfferNote?: string | null;

  @IsOptional()
  @IsUUID('all', { message: 'Pick the thank-you offer product again.' })
  postOfferId?: string | null;

  @IsOptional()
  @IsInt({ message: 'The thank-you offer discount is a whole percent.' })
  @Min(0, { message: 'The thank-you offer discount can’t be negative.' })
  @Max(POST_OFFER_PERCENT_BOUNDS.max, {
    message: `The thank-you offer discount is at most ${POST_OFFER_PERCENT_BOUNDS.max}%.`,
  })
  postOfferPercent?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  buyWithTitle: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  upsellTitle: string | null;

  @IsBoolean()
  isDraft: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  lowStockAlert: number | null;

  @IsOptional()
  @IsInt()
  @Min(1, { message: 'Max pieces per order must be at least 1.' })
  @Max(MAX_BUNDLE_PIECES, {
    message: `Max pieces per order can be at most ${MAX_BUNDLE_PIECES}.`,
  })
  maxPerOrder: number | null;

  @IsBoolean()
  allowPreorder: boolean;

  @IsArray()
  @ArrayMaxSize(20, { message: 'Add at most 20 questions.' })
  @ValidateNested({ each: true })
  @Type(() => ProductFaqDto)
  faqs: ProductFaqDto[];

  @IsIn(PRODUCT_FAQ_SOURCES, { message: 'Choose Default or Custom questions.' })
  faqSource: ProductFaqSource;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  focusKeyword: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  imageAlt: string | null;

  @IsArray()
  @ArrayMaxSize(MAX_BUNDLES, { message: `Add at most ${MAX_BUNDLES} bundles.` })
  @ValidateNested({ each: true })
  @Type(() => ProductBundleInputDto)
  bundles: ProductBundleInputDto[];

  @IsArray()
  @ArrayMaxSize(2, { message: 'Add at most 2 videos.' })
  @ValidateNested({ each: true })
  @Type(() => ProductVideoInputDto)
  videos: ProductVideoInputDto[];
}

/** Multipart body: the form as JSON in `data`, plus up to 20 `images` files. */
export class ProductFormBodyDto {
  @ApiProperty({ description: 'AdminProductInput as JSON' })
  @IsString()
  @MaxLength(200_000)
  data: string;
}
