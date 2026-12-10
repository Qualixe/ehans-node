import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  LOGIN_LIMIT_BOUNDS,
  OTP_ABOVE_MAX,
  RANKING_PERIODS,
  type RankingPeriod,
  type SecuritySettings,
  TEAM_PERIODS,
  type TeamPeriod,
} from '@ehans/shared';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class SettleDto {
  @ApiProperty({ example: 'steadfast' })
  @IsIn(['steadfast', 'pathao', 'redx', 'paperfly'])
  courier: string;
}

export class FraudLookupQueryDto {
  @ApiProperty({ example: '01712345678' })
  @IsString()
  @MaxLength(20)
  phone: string;

  @ApiPropertyOptional({
    description: 'true = run the BD Courier check (else only the saved result)',
  })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  run?: boolean;

  @ApiPropertyOptional({
    description: 'true = ask BD Courier again even if a recent result is saved',
  })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  fresh?: boolean;
}

export class SecuritySettingsDto implements SecuritySettings {
  @ApiProperty({ minimum: 0, maximum: 100, description: '0 = off' })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  autoHoldBelow: number;

  @ApiProperty({ minimum: 0, maximum: 50, description: '0 = no limit' })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(50)
  maxPerDay: number;

  @ApiProperty({ minimum: 1, maximum: 720 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(720)
  dupWindowHours: number;

  @ApiProperty()
  @IsBoolean()
  autoCheck: boolean;

  @ApiProperty({ description: 'Numbers below the hold % pay an advance online first' })
  @IsBoolean()
  advanceRisky: boolean;

  @ApiProperty({ minimum: 0, maximum: 100000, description: '0 = the delivery charge' })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100_000)
  advanceAmount: number;

  @ApiProperty({ description: 'Checkout asks for an SMS code' })
  @IsBoolean()
  otp: boolean;

  @ApiProperty({
    minimum: 0,
    maximum: OTP_ABOVE_MAX,
    description: 'Ask for the SMS code when products total + open orders reach this (0 = off)',
  })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(OTP_ABOVE_MAX)
  otpAbove: number;

  @ApiProperty({ description: 'Staff must use two-step login' })
  @IsBoolean()
  twoFactorStaff: boolean;

  @ApiProperty({ minimum: 3, maximum: 20, description: 'Wrong passwords per account before lock' })
  @Type(() => Number)
  @IsInt()
  @Min(LOGIN_LIMIT_BOUNDS.maxAttempts.min)
  @Max(LOGIN_LIMIT_BOUNDS.maxAttempts.max)
  loginMaxAttempts: number;

  @ApiProperty({ minimum: 1, maximum: 1440, description: 'Lock length in minutes' })
  @Type(() => Number)
  @IsInt()
  @Min(LOGIN_LIMIT_BOUNDS.lockMinutes.min)
  @Max(LOGIN_LIMIT_BOUNDS.lockMinutes.max)
  loginLockMinutes: number;

  @ApiProperty({ minimum: 0, maximum: 500, description: 'Wrong passwords per network (0 = off)' })
  @Type(() => Number)
  @IsInt()
  @Min(LOGIN_LIMIT_BOUNDS.ipMax.min)
  @Max(LOGIN_LIMIT_BOUNDS.ipMax.max)
  loginIpMax: number;
}

export class TeamQueryDto {
  @ApiPropertyOptional({ enum: TEAM_PERIODS, default: 'today' })
  @IsOptional()
  @IsIn(TEAM_PERIODS)
  period?: TeamPeriod;
}

export class RankingQueryDto {
  @ApiPropertyOptional({ enum: RANKING_PERIODS, default: 'month' })
  @IsOptional()
  @IsIn(RANKING_PERIODS)
  period?: RankingPeriod;
}
