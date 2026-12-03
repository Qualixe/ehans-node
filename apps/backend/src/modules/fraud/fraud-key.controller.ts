import { Body, Controller, Delete, Get, Header, Put } from '@nestjs/common';
import { ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import type { AdminUser, BdCourierKeyView } from '@ehans/shared';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';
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

  @Delete()
  @ApiOperation({ summary: 'Remove the saved key (the environment key, if any, still applies)' })
  remove(@CurrentAdmin() admin: AdminUser): Promise<BdCourierKeyView> {
    return this.fraud.removeKey(admin);
  }
}
