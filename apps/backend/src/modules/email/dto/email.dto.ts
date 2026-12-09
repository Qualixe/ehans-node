import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  EMAIL_LIMITS,
  EMAIL_MAX_RECIPIENTS,
  EMAIL_SECURITY,
  type EmailSecurity,
  type EmailSettingsInput,
} from '@ehans/shared';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { PLAIN_ADDRESS } from '../smtp-client.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const trimAll = ({ value }: { value: unknown }) =>
  Array.isArray(value) ? value.map((v) => (typeof v === 'string' ? v.trim() : v)) : value;

/** Settings → Email (an empty password keeps the saved one). */
export class EmailSettingsDto implements EmailSettingsInput {
  @ApiProperty({ example: 'smtp.example.com', maxLength: EMAIL_LIMITS.host })
  @Transform(trim)
  @IsString()
  @MaxLength(EMAIL_LIMITS.host)
  @Matches(/^$|^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i, {
    message: 'Enter the SMTP server name, e.g. smtp.hostinger.com.',
  })
  host!: string;

  @ApiProperty({ example: 465 })
  @IsInt()
  @Min(1)
  @Max(65535)
  port!: number;

  @ApiProperty({ enum: EMAIL_SECURITY })
  @IsIn(EMAIL_SECURITY)
  security!: EmailSecurity;

  @ApiProperty({ maxLength: EMAIL_LIMITS.username })
  @Transform(trim)
  @IsString()
  @MaxLength(EMAIL_LIMITS.username)
  username!: string;

  @ApiPropertyOptional({ maxLength: EMAIL_LIMITS.password })
  @IsOptional()
  @IsString()
  @MaxLength(EMAIL_LIMITS.password)
  password?: string;

  @ApiProperty({ example: 'shop@example.com' })
  @Transform(trim)
  @IsString()
  @ValidateIf((o: EmailSettingsDto) => o.fromEmail !== '')
  @Matches(PLAIN_ADDRESS, {
    message: 'Enter the address the emails come from, e.g. shop@example.com.',
  })
  @MaxLength(254)
  fromEmail!: string;

  @ApiProperty({ maxLength: EMAIL_LIMITS.fromName })
  @Transform(trim)
  @IsString()
  @MaxLength(EMAIL_LIMITS.fromName)
  @Matches(/^[^\r\n]*$/)
  fromName!: string;

  @ApiProperty({ type: [String], maxItems: EMAIL_MAX_RECIPIENTS })
  @Transform(trimAll)
  @IsArray()
  @ArrayMaxSize(EMAIL_MAX_RECIPIENTS, {
    message: `Up to ${EMAIL_MAX_RECIPIENTS} addresses can receive the emails.`,
  })
  @IsEmail({}, { each: true, message: 'Each recipient must be a valid email address.' })
  @Matches(PLAIN_ADDRESS, { each: true, message: 'Each recipient must be a plain email address.' })
  recipients!: string[];

  @ApiProperty()
  @IsBoolean()
  contactMessages!: boolean;
}
