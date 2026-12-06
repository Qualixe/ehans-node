import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  BD_MOBILE,
  SMS_LIMITS,
  type SmsEvent,
  type SmsSettingsInput,
  type SmsTemplate,
} from '@ehans/shared';
import { SMS_GATEWAY_IDS, type SmsGatewayId } from '@ehans/shared';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
  IsIn,
  IsObject,
  registerDecorator,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class SmsTemplateDto implements SmsTemplate {
  @ApiProperty()
  @IsBoolean()
  on!: boolean;

  @ApiProperty({ maxLength: SMS_LIMITS.text })
  @IsString()
  @MaxLength(SMS_LIMITS.text, { message: `Keep each message under ${SMS_LIMITS.text} characters.` })
  text!: string;
}

export class SmsTemplatesDto implements Record<SmsEvent, SmsTemplate> {
  @ApiProperty({ type: SmsTemplateDto })
  @ValidateNested()
  @Type(() => SmsTemplateDto)
  placed!: SmsTemplateDto;

  @ApiProperty({ type: SmsTemplateDto })
  @ValidateNested()
  @Type(() => SmsTemplateDto)
  confirmed!: SmsTemplateDto;

  @ApiProperty({ type: SmsTemplateDto })
  @ValidateNested()
  @Type(() => SmsTemplateDto)
  shipped!: SmsTemplateDto;

  @ApiProperty({ type: SmsTemplateDto })
  @ValidateNested()
  @Type(() => SmsTemplateDto)
  delivered!: SmsTemplateDto;

  @ApiProperty({ type: SmsTemplateDto })
  @ValidateNested()
  @Type(() => SmsTemplateDto)
  cancelled!: SmsTemplateDto;
}

export class SmsSettingsDto implements SmsSettingsInput {
  @ApiProperty()
  @IsBoolean()
  enabled!: boolean;

  @ApiPropertyOptional({ description: 'Empty keeps the saved key.' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(SMS_LIMITS.apiKey)
  @Matches(/^[\w-]*$/, { message: 'The API key has only letters, digits, - and _.' })
  apiKey?: string;

  @ApiProperty({ example: '8809617600000' })
  @Transform(trim)
  @IsString()
  @MaxLength(SMS_LIMITS.senderId)
  @Matches(/^[\w .-]*$/, { message: 'Enter the sender ID exactly as BulkSMSBD shows it.' })
  senderId!: string;

  @ApiProperty({ type: SmsTemplatesDto })
  @ValidateNested()
  @Type(() => SmsTemplatesDto)
  templates!: SmsTemplatesDto;
}

export class SmsTestDto {
  @ApiProperty({ example: '01712345678' })
  @Transform(trim)
  @IsString()
  @Matches(BD_MOBILE, { message: 'Enter a Bangladeshi mobile number (01XXXXXXXXX).' })
  phone!: string;
}

export class SmsSendDto extends SmsTestDto {
  @ApiProperty({ maxLength: SMS_LIMITS.text })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Type a message.' })
  @MaxLength(SMS_LIMITS.text, { message: `Keep the message under ${SMS_LIMITS.text} characters.` })
  message!: string;

  @ApiPropertyOptional({ example: 'EM-1234' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  @Matches(/^[\w-]+$/)
  orderNumber?: string;
}

const OTHER_GATEWAYS = SMS_GATEWAY_IDS.filter((g) => g !== 'bulksmsbd');

export class SmsGatewayParamDto {
  @ApiProperty({ enum: OTHER_GATEWAYS })
  @IsIn(OTHER_GATEWAYS)
  id!: Exclude<SmsGatewayId, 'bulksmsbd'>;
}

/** One gateway's fields by key (a secret left empty keeps the saved one). */
export class SmsGatewayDto {
  @ApiProperty({ example: { apiKey: 'xxxx', senderId: '8809617600000' } })
  @IsObject()
  @IsStringRecord()
  values!: Record<string, string>;
}

export class SmsProviderDto {
  @ApiProperty({ enum: SMS_GATEWAY_IDS })
  @IsIn(SMS_GATEWAY_IDS)
  provider!: SmsGatewayId;
}

/** Test SMS, optionally through one gateway (default: the active one). */
export class SmsGatewayTestDto extends SmsTestDto {
  @ApiPropertyOptional({ enum: SMS_GATEWAY_IDS })
  @IsOptional()
  @IsIn(SMS_GATEWAY_IDS)
  gateway?: SmsGatewayId;
}

/** Every value is a string of at most 300 characters (at most 10 keys). */
function IsStringRecord() {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name: 'isStringRecord',
      target: object.constructor,
      propertyName,
      options: { message: 'Each field is text of at most 300 characters.' },
      validator: {
        validate: (value: unknown) =>
          !!value &&
          typeof value === 'object' &&
          !Array.isArray(value) &&
          Object.keys(value).length <= 10 &&
          Object.values(value).every((v) => typeof v === 'string' && v.length <= 300),
      },
    });
}
