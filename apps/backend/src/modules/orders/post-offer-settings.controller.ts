import { Body, Controller, Get, Put } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import {
  POST_OFFER_BADGE_MAX,
  POST_OFFER_PERCENT_BOUNDS,
  type PostOfferSettings,
} from '@ehans/shared';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { AdminOnly } from '../auth/admin.guard.js';
import { SettingsService } from '../settings/settings.service.js';

export class PostOfferSettingsDto implements PostOfferSettings {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty({
    minimum: 0,
    maximum: POST_OFFER_PERCENT_BOUNDS.max,
    description: `0 = no extra discount (the product's own saving), else ${POST_OFFER_PERCENT_BOUNDS.min}–${POST_OFFER_PERCENT_BOUNDS.max}`,
  })
  @Type(() => Number)
  // 0 skips the checks below (ValidateIf covers the whole property)
  @ValidateIf((o: PostOfferSettingsDto) => o.percent !== 0)
  @IsInt()
  @Min(POST_OFFER_PERCENT_BOUNDS.min)
  @Max(POST_OFFER_PERCENT_BOUNDS.max)
  percent: number;

  @ApiPropertyOptional({ nullable: true, description: 'null = automatic' })
  @IsOptional()
  @IsUUID()
  productId: string | null;

  @ApiProperty()
  @IsBoolean()
  packs: boolean;

  @ApiPropertyOptional({
    maxLength: POST_OFFER_BADGE_MAX,
    description: 'Badge text; {percent} = the percent off; empty = the default',
  })
  @IsOptional()
  @IsString()
  @MaxLength(POST_OFFER_BADGE_MAX)
  badge: string;
}

/** Marketing → Discounts → Thank-you offer: on/off, percent off, which product, packs, badge text. */
@ApiTags('checkout')
@AdminOnly('marketing')
@Controller('admin/post-offer')
export class PostOfferSettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  @ApiOkResponse({ description: 'PostOfferSettings' })
  get(): Promise<PostOfferSettings> {
    return this.settings.postOffer();
  }

  @Put()
  @ApiOperation({ summary: 'Save the thank-you offer settings' })
  @ApiOkResponse({ description: 'PostOfferSettings' })
  async save(@Body() body: PostOfferSettingsDto): Promise<PostOfferSettings> {
    await this.settings.setPostOffer({
      enabled: body.enabled,
      percent: body.percent,
      productId: body.productId ?? null,
      packs: body.packs,
      badge: (body.badge ?? '').trim(),
    });
    return this.settings.postOffer();
  }
}
