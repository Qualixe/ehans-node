import { ApiPropertyOptional } from '@nestjs/swagger';
import { REPORT_PERIODS, REPORT_TABS, type ReportPeriod, type ReportTab } from '@ehans/shared';
import { Type } from 'class-transformer';
import { IsIn, IsOptional, Matches } from 'class-validator';

export class ReportQueryDto {
  @ApiPropertyOptional({ enum: Object.keys(REPORT_TABS), default: 'daily' })
  @IsOptional()
  @IsIn(Object.keys(REPORT_TABS))
  tab?: ReportTab;

  @ApiPropertyOptional({ enum: REPORT_PERIODS, default: 30, description: 'Days back from today' })
  @IsOptional()
  @Type(() => Number)
  @IsIn(REPORT_PERIODS)
  days?: ReportPeriod;

  @ApiPropertyOptional({ example: '2026-11-01', description: 'Custom range start (Dhaka day)' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'from must be a date (YYYY-MM-DD).' })
  from?: string;

  @ApiPropertyOptional({ example: '2026-11-30', description: 'Custom range end (Dhaka day)' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'to must be a date (YYYY-MM-DD).' })
  to?: string;
}
