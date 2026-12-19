import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  BD_MOBILE,
  type CheckoutItemInput,
  type CheckoutMode,
  type CheckoutPaymentMethod,
  type CheckoutQuoteRequest,
  MANUAL_METHODS,
  ONLINE_METHODS,
  TRX_ID_PATTERN,
  MAX_BUNDLE_PIECES,
  type PlaceOrderRequest,
  type PostOfferChoice,
} from '@ehans/shared';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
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
  ValidateIf,
  ValidateNested,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
/** 01XXXXXXXXX whatever was typed (+88 / spaces / dashes). */
const phone = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.replace(/[\s-]/g, '').replace(/^\+?88(?=01)/, '') : value;

export class CheckoutItemDto implements CheckoutItemInput {
  @ApiProperty()
  @IsUUID()
  productId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  variantId?: string | null;

  @ApiProperty({ minimum: 1, maximum: MAX_BUNDLE_PIECES })
  @IsInt()
  @Min(1)
  // lines of one product are merged before the per-item limit is checked
  @Max(MAX_BUNDLE_PIECES, {
    message: `You can order at most ${MAX_BUNDLE_PIECES} of one item at a time.`,
  })
  quantity: number;
}

export class CheckoutQuoteDto implements CheckoutQuoteRequest {
  @ApiProperty({ type: [CheckoutItemDto] })
  @IsArray()
  @ArrayMinSize(1, { message: 'Your bag is empty.' })
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CheckoutItemDto)
  items: CheckoutItemDto[];

  @ApiPropertyOptional({ description: 'District key (sets the delivery charge)' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  district?: string | null;

  @ApiPropertyOptional({ example: 'EID10' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(40)
  couponCode?: string | null;

  @ApiPropertyOptional({ description: 'Shopper phone, for the per-customer coupon limit' })
  @IsOptional()
  @Transform(phone)
  @IsString()
  @MaxLength(20)
  phone?: string | null;

  @ApiPropertyOptional({ description: 'Quoted on this landing page: its offer price applies' })
  @IsOptional()
  @IsUUID()
  landingPageId?: string | null;

  @ApiPropertyOptional({ description: 'Report stock per line instead of refusing the quote' })
  @IsOptional()
  @IsBoolean()
  stockReport?: boolean;

  @ApiPropertyOptional({ description: 'Cart checkout: include the order bump offer' })
  @IsOptional()
  @IsBoolean()
  withBump?: boolean;

  @ApiPropertyOptional({ description: 'Cart checkout: the order bump is added (in the totals)' })
  @IsOptional()
  @IsBoolean()
  addBump?: boolean;

  @ApiPropertyOptional({
    description: "The order bump's variant and pieces (default: the offer's variant, 1 piece)",
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => PostOfferChoiceDto)
  bumpChoice?: PostOfferChoice | null;
}

/** Checkout "Billing address" (optional). */
export class BillingAddressDto {
  @ApiProperty({ maxLength: 100 })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Please enter the billing name.' })
  @MaxLength(100)
  name: string;

  @ApiProperty({ example: '01712345678', description: 'BD mobile, or +digits outside Bangladesh' })
  @Transform(phone)
  @IsString()
  @ValidateIf((o: BillingAddressDto) => !o.country || o.country === 'Bangladesh')
  @Matches(BD_MOBILE, { message: 'Please enter a valid billing mobile number (01XXXXXXXXX).' })
  phone: string;

  @ApiPropertyOptional({ maxLength: 254 })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() || null : value,
  )
  @ValidateIf((_, v) => v !== null)
  @IsEmail({}, { message: 'Please enter a valid billing email address.' })
  @MaxLength(254)
  email?: string | null;

  @ApiPropertyOptional({ example: 'Bangladesh', maxLength: 60 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(60)
  country?: string;

  /** Outside Bangladesh: an international number (checked here, since the rule above is off). */
  @ValidateIf((o: BillingAddressDto) => Boolean(o.country) && o.country !== 'Bangladesh')
  @Matches(/^\+?\d{6,19}$/, { message: 'Please enter a valid billing phone number.' })
  get intlPhone(): string {
    return this.phone;
  }

  @ApiProperty({ maxLength: 500 })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Please enter the billing address.' })
  @MaxLength(500)
  address: string;
}

/** glowy QuickCheckoutRequest / StoreCheckoutRequest (cash on delivery). */
export class PlaceOrderDto implements PlaceOrderRequest {
  @ApiProperty({ enum: ['buy_now', 'cart'] })
  @IsIn(['buy_now', 'cart'])
  mode: CheckoutMode;

  @ApiProperty({ type: [CheckoutItemDto] })
  @IsArray()
  @ArrayMinSize(1, { message: 'Your bag is empty.' })
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CheckoutItemDto)
  items: CheckoutItemDto[];

  @ApiProperty({ maxLength: 100 })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Please enter your name.' })
  @MaxLength(100)
  customerName: string;

  @ApiProperty({ example: '01712345678' })
  // stored as 01XXXXXXXXX whatever the shopper typed (+88 / spaces / dashes)
  @Transform(phone)
  @IsString()
  @Matches(BD_MOBILE, { message: 'Please enter a valid Bangladeshi mobile number (01XXXXXXXXX).' })
  phone: string;

  @ApiPropertyOptional({ maxLength: 254 })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() || null : value,
  )
  @ValidateIf((_, v) => v !== null)
  @IsEmail({}, { message: 'Please enter a valid email address.' })
  @MaxLength(254)
  email?: string | null;

  @ApiProperty({ maxLength: 500 })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Please enter your delivery address.' })
  @MaxLength(500)
  address: string;

  @ApiPropertyOptional({ type: BillingAddressDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => BillingAddressDto)
  billing?: BillingAddressDto | null;

  @ApiProperty({ description: 'District key' })
  @IsString()
  @MinLength(1, { message: 'Please choose your district.' })
  @MaxLength(40)
  district: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  note?: string | null;

  @ApiPropertyOptional({ example: 'EID10' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(40)
  couponCode?: string | null;

  @ApiPropertyOptional({ description: 'Placed from this landing page (/lp/<slug>)' })
  @IsOptional()
  @IsUUID()
  landingPageId?: string | null;

  @ApiPropertyOptional({ description: "This browser's incomplete-checkout draft" })
  @IsOptional()
  @Matches(/^[A-Za-z0-9_-]{16,64}$/)
  sessionKey?: string | null;

  @ApiPropertyOptional({
    enum: ['cod', ...ONLINE_METHODS, ...MANUAL_METHODS],
    default: 'cod',
  })
  @IsOptional()
  @IsIn(['cod', ...ONLINE_METHODS, ...MANUAL_METHODS])
  paymentMethod?: CheckoutPaymentMethod;

  @ApiPropertyOptional({ description: 'Send Money: the TrxID from the bKash / Nagad app' })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @ValidateIf(
    (o: PlaceOrderDto) => o.paymentMethod === 'bkash_manual' || o.paymentMethod === 'nagad_manual',
  )
  @Matches(TRX_ID_PATTERN, { message: 'Please type the transaction ID (TrxID) from your app.' })
  trxId?: string | null;

  @ApiPropertyOptional({ description: 'Cart checkout: the order bump was added' })
  @IsOptional()
  @IsBoolean()
  addBump?: boolean;

  @ApiPropertyOptional({
    description: "The order bump's variant and pieces (default: the offer's variant, 1 piece)",
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => PostOfferChoiceDto)
  bumpChoice?: PostOfferChoice | null;

  @ApiPropertyOptional({
    enum: [50, 75, 100],
    default: 100,
    description: 'bKash: percent paid now',
  })
  @IsOptional()
  @IsIn([50, 75, 100])
  paymentPlan?: 50 | 75 | 100;

  @ApiPropertyOptional({ description: 'Fraud & security OTP: the code sent by SMS' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  otpCode?: string | null;

  @ApiPropertyOptional({ description: 'Pay only the advance asked from a risky number online' })
  @IsOptional()
  @IsBoolean()
  advanceOnly?: boolean;

  @ApiPropertyOptional({ description: 'bKash: the storefront callback page (an allowed origin)' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  paymentReturnUrl?: string | null;
}

/** Storefront: the shopper's half-filled Buy now / checkout form (order panel "Incomplete orders"). */
export class IncompleteCaptureDto {
  @ApiProperty()
  @Matches(/^[A-Za-z0-9_-]{16,64}$/)
  sessionKey: string;

  @ApiProperty()
  @IsString()
  @MaxLength(20)
  phone: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  district?: string | null;

  @ApiProperty({ type: [CheckoutItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CheckoutItemDto)
  items: CheckoutItemDto[];

  @ApiProperty({ example: 'Address' })
  @IsString()
  @MaxLength(40)
  step: string;
}

export class OrderNumberParamDto {
  @ApiProperty({ example: 'EH261123ABCDE' })
  @IsString()
  @Matches(/^EH\d{6}[A-Z0-9]{5}$/)
  number: string;
}

export class OrderTokenQueryDto {
  @ApiProperty({ description: "The confirmation link's secret" })
  @IsString()
  @MaxLength(64)
  t: string;
}

/** POST /orders/:number/post-offer: the variant and pieces picked (both optional). */
export class PostOfferChoiceDto {
  @ApiPropertyOptional({ description: 'Variant of the offered product (default: the offer’s)' })
  @IsOptional()
  @IsUUID()
  variantId?: string;

  @ApiPropertyOptional({ description: '1, or the pieces of one of its packs', minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_BUNDLE_PIECES)
  quantity?: number;
}

/** POST /checkout/otp: text a 6-digit code to this number. */
export class CheckoutOtpDto {
  @ApiProperty({ example: '01712345678' })
  @Transform(phone)
  @IsString()
  @Matches(/^01[3-9]\d{8}$/, { message: 'Enter an 11-digit mobile number starting with 01.' })
  phone: string;
}
