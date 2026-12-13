import { Body, Controller, Delete, Get, Header, Put } from '@nestjs/common';
import { ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import {
  type AdminUser,
  type BdCourierKeyView,
  FRAUD_SOURCES,
  type FraudSource,
} from '@ehans/shared';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { AdminOnly, CurrentAdmin } from '../auth/admin.guard.js';
import { FraudService } from './fraud.service.js';

export class BdCourierKeyDto {
  @ApiPropertyOptional({ description: 'Empty keeps the saved value' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(300)
  apiKey?: string | null;
}

export class FraudSourceDto {
  @ApiProperty({ enum: FRAUD_SOURCES })
  @IsIn(FRAUD_SOURCES)
  source: FraudSource;
}

export class FraudOnDto {
  @ApiProperty()
  @IsBoolean()
  on: boolean;
}

/** Settings → Couriers: the BD Courier fraud-check API key (section `settings`). */
@ApiTags('admin: couriers')
@AdminOnly('settings')
@Controller('admin/fraud-key')
export class FraudKeyController {
  constructor(private readonly fraud: FraudService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'BD Courier key (hidden, only the last 4 characters)' })
  view(): Promise<BdCourierKeyView> {
    return this.fraud.keyView();
  }

  @Put()
  @ApiOperation({ summary: 'Save the BD Courier API key' })
  save(@Body() body: BdCourierKeyDto, @CurrentAdmin() admin: AdminUser): Promise<BdCourierKeyView> {
    return this.fraud.saveKey(body.apiKey, admin);
  }

  @Put('source')
  @ApiOperation({ summary: 'Fraud checker → Integrations: the source every fraud check uses' })
  setSource(
    @Body() body: FraudSourceDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<BdCourierKeyView> {
    return this.fraud.setSource(body.source, admin);
  }

  @Put('on')
  @ApiOperation({ summary: 'Switch the fraud checker on or off (off = no lookups anywhere)' })
  setOn(@Body() body: FraudOnDto, @CurrentAdmin() admin: AdminUser): Promise<BdCourierKeyView> {
    return this.fraud.setOn(body.on, admin);
  }

  @Delete()
  @ApiOperation({ summary: 'Remove the saved key (the environment key, if any, still applies)' })
  remove(@CurrentAdmin() admin: AdminUser): Promise<BdCourierKeyView> {
    return this.fraud.removeKey(admin);
  }
}
