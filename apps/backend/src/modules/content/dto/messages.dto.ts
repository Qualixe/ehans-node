import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  BD_MOBILE,
  CONTACT_SUBJECTS,
  type ContactMessageInput,
  type ContactSubject,
  type MessageFilter,
} from '@ehans/shared';
import { Transform, Type } from 'class-transformer';
import {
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
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** The storefront contact form. */
export class ContactMessageDto implements ContactMessageInput {
  @ApiProperty({ maxLength: 100 })
  @Transform(trim)
  @IsString()
  @MinLength(2, { message: 'Please enter your name.' })
  @MaxLength(100)
  name: string;

  @ApiProperty({ example: '01712345678' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.replace(/[\s-]/g, '').replace(/^\+?88(?=01)/, '') : value,
  )
  @IsString()
  @Matches(BD_MOBILE, { message: 'Enter a valid 11-digit mobile number.' })
  phone: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || null : value))
  @IsEmail({}, { message: 'Enter a valid email address.' })
  @MaxLength(254)
  email: string | null;

  @ApiProperty({ enum: CONTACT_SUBJECTS })
  @IsIn(CONTACT_SUBJECTS, { message: 'Choose a subject.' })
  subject: ContactSubject;

  @ApiProperty({ minLength: 10, maxLength: 3000 })
  @Transform(trim)
  @IsString()
  @MinLength(10, { message: 'Please write at least 10 characters.' })
  @MaxLength(3000, { message: 'Please keep the message under 3000 characters.' })
  message: string;
}

export class MessagesQueryDto {
  @ApiPropertyOptional({ enum: ['inbox', 'unread', 'archived'] })
  @IsOptional()
  @IsIn(['inbox', 'unread', 'archived'])
  filter?: MessageFilter;

  @ApiPropertyOptional({ description: 'Name, phone, email or text contains' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  q?: string;

  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_000)
  page?: number;
}

export class MessageUpdateDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  read?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  archived?: boolean;
}

export class MessageIdParamDto {
  @ApiProperty()
  @IsUUID()
  id: string;
}
