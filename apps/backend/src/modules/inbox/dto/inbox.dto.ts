import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { INBOX_CHANNELS, type InboxChannel, type InboxSettingsInput } from '@ehans/shared';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class InboxListQueryDto {
  @ApiPropertyOptional({ enum: INBOX_CHANNELS })
  @IsOptional()
  @IsIn(INBOX_CHANNELS)
  channel?: InboxChannel;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ description: '"1" = only conversations with unread messages' })
  @IsOptional()
  @IsIn(['1', '0'])
  unread?: '1' | '0';
}

export class InboxIdParamDto {
  @ApiProperty()
  @IsUUID()
  id: string;
}

export class InboxReplyDto {
  @ApiProperty({ maxLength: 2000 })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Type a message first.' })
  @MaxLength(2000)
  text: string;
}

class MessengerSettingsDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MaxLength(40)
  pageId: string;

  @ApiPropertyOptional({ description: 'Empty keeps the saved value' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  pageToken?: string | null;
}

class InstagramSettingsDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MaxLength(40)
  accountId: string;
}

class WhatsappSettingsDto {
  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MaxLength(40)
  phoneNumberId: string;

  @ApiPropertyOptional({ description: 'Empty keeps the saved value' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  token?: string | null;
}

export class InboxSettingsDto implements InboxSettingsInput {
  @ApiPropertyOptional({ description: 'Meta app secret; empty keeps the saved value' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  appSecret?: string | null;

  @ApiProperty({ type: MessengerSettingsDto })
  @ValidateNested()
  @Type(() => MessengerSettingsDto)
  messenger: MessengerSettingsDto;

  @ApiProperty({ type: InstagramSettingsDto })
  @ValidateNested()
  @Type(() => InstagramSettingsDto)
  instagram: InstagramSettingsDto;

  @ApiProperty({ type: WhatsappSettingsDto })
  @ValidateNested()
  @Type(() => WhatsappSettingsDto)
  whatsapp: WhatsappSettingsDto;
}
