import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { type AdCampaignInput, SMS_AUDIENCES, SMS_LIMITS, type SmsAudience } from '@ehans/shared';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const MAX = 100_000_000;

export class AdCampaignBodyDto implements AdCampaignInput {
  @ApiProperty({ example: 'Magic Eraser · Conversion' })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Enter the campaign name.' })
  @MaxLength(120)
  name: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID('all', { message: 'Choose the landing page again.' })
  landingPageId: string | null;

  @ApiProperty()
  @IsBoolean()
  isActive: boolean;

  @ApiProperty({ description: 'Taka per day' })
  @IsInt({ message: 'The daily budget is whole taka.' })
  @Min(0)
  @Max(MAX)
  dailyBudget: number;

  @ApiProperty({ description: 'Last 7 days, taka' })
  @IsInt({ message: 'The spend is whole taka.' })
  @Min(0)
  @Max(MAX)
  spend: number;

  @ApiProperty({ description: 'Last 7 days' })
  @IsInt({ message: 'Clicks are a whole number.' })
  @Min(0)
  @Max(MAX)
  clicks: number;

  @ApiProperty({ description: 'Last 7 days; ignored when a landing page is linked' })
  @IsInt({ message: 'Orders are a whole number.' })
  @Min(0)
  @Max(MAX)
  orders: number;
}

export class CampaignActiveDto {
  @ApiProperty()
  @IsBoolean()
  isActive: boolean;
}

export class MarketingIdDto {
  @ApiProperty()
  @IsUUID()
  id: string;
}

export class SmsCampaignBodyDto {
  @ApiProperty({ enum: SMS_AUDIENCES })
  @IsIn([...SMS_AUDIENCES], { message: 'Choose who to send to.' })
  audience: SmsAudience;

  @ApiProperty({ maxLength: SMS_LIMITS.text })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Write a message.' })
  @MaxLength(SMS_LIMITS.text, { message: `Keep the message under ${SMS_LIMITS.text} characters.` })
  message: string;

  @ApiProperty({ description: 'The number of people the sender confirmed' })
  @IsInt()
  @Min(1, { message: 'There is nobody in this audience.' })
  @Max(1_000_000)
  expected: number;
}
