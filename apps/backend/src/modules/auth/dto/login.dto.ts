import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'owner@example.com' })
  @IsEmail({}, { message: 'Enter a valid email address.' })
  @MaxLength(254)
  email: string;

  @ApiProperty()
  @IsString()
  @MinLength(1, { message: 'Enter your password.' })
  @MaxLength(200)
  password: string;

  @ApiPropertyOptional({ description: 'Keep me signed in (30 days instead of 12 hours)' })
  @IsOptional()
  @IsBoolean()
  remember?: boolean;
}

/** Sign-in step 2 (two-step login): the ticket from step 1 and the app's 6-digit code. */
export class LoginTwoFactorDto {
  @ApiProperty()
  @IsString()
  @MinLength(20)
  @MaxLength(100)
  ticket: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  @Matches(/^\s*\d{3}\s?\d{3}\s*$/, { message: 'Enter the 6-digit code from the app.' })
  code: string;
}

export class TwoFactorCodeDto {
  @ApiProperty({ example: '123456' })
  @IsString()
  @Matches(/^\s*\d{3}\s?\d{3}\s*$/, { message: 'Enter the 6-digit code from the app.' })
  code: string;
}
