import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  type CarrybeeSettingsInput,
  COURIER_IDS,
  type CourierDefaults,
  type CourierName,
  type CourierPreferencesInput,
  type PathaoSettingsInput,
  type SteadfastSettingsInput,
} from '@ehans/shared';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CourierParamDto {
  @ApiProperty({ enum: COURIER_IDS })
  @IsIn(COURIER_IDS)
  courier: CourierName;
}

export class CarrybeeSettingsDto implements CarrybeeSettingsInput {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  clientId: string;

  @ApiProperty({ description: 'Client context from CarryBee API Integration' })
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  clientContext: string;

  @ApiProperty({ example: '12345' })
  @Transform(trim)
  @IsString()
  @MaxLength(20)
  storeId: string;

  @ApiProperty()
  @IsBoolean()
  sandbox: boolean;

  @ApiPropertyOptional({ description: 'Empty keeps the saved value' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(300)
  clientSecret?: string | null;
}

/** Booking defaults: parcel weight and rider note. */
export class CourierDefaultsDto implements CourierDefaults {
  @ApiProperty({ minimum: 0.1, maximum: 25, example: 0.5 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Enter the weight in kg, e.g. 0.5.' })
  @Min(0.1, { message: 'The weight is at least 0.1 kg.' })
  @Max(25, { message: 'The weight is at most 25 kg.' })
  weightKg: number;

  @ApiProperty({ maxLength: 250, example: 'Call before delivery' })
  @Transform(trim)
  @IsString()
  @MaxLength(250)
  note: string;
}

export class CourierWebhookDto {
  @ApiProperty({ description: 'true = make a new secret (the old one stops working), false = off' })
  @IsBoolean()
  on: boolean;
}

export class SteadfastSettingsDto implements SteadfastSettingsInput {
  @ApiPropertyOptional({ description: 'Empty keeps the saved value' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  apiKey?: string | null;

  @ApiPropertyOptional({ description: 'Empty keeps the saved value' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  secretKey?: string | null;
}

export class PathaoSettingsDto implements PathaoSettingsInput {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  clientId: string;

  @ApiProperty({ description: 'Pathao merchant login email' })
  @Transform(trim)
  @IsString()
  @MaxLength(150)
  username: string;

  @ApiProperty({ example: '12345' })
  @Transform(trim)
  @IsString()
  @MaxLength(20)
  storeId: string;

  @ApiProperty()
  @IsBoolean()
  sandbox: boolean;

  @ApiPropertyOptional({ description: 'Empty keeps the saved value' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  clientSecret?: string | null;

  @ApiPropertyOptional({ description: 'Empty keeps the saved value' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  password?: string | null;
}

export class CourierPreferencesDto implements CourierPreferencesInput {
  @ApiPropertyOptional({ enum: COURIER_IDS, nullable: true })
  @IsOptional()
  @IsIn(COURIER_IDS)
  defaultCourier: CourierName | null;

  @ApiProperty({ description: 'Book confirmed orders with the default courier (Steadfast only)' })
  @IsBoolean()
  autoSend: boolean;
}
