import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  DASHBOARD_PRESETS,
  type DashboardPreset,
  REPORT_PRESETS,
  type ReportPreset,
} from '@ehans/shared';
import { IsIn, IsOptional, Matches } from 'class-validator';

export class ReportQueryDto {
  @ApiPropertyOptional({ enum: REPORT_PRESETS, default: '30d' })
  @IsOptional()
  @IsIn(REPORT_PRESETS)
  preset?: ReportPreset;

  @ApiPropertyOptional({ example: '2026-11-01', description: 'Custom range start (Dhaka day)' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'from must be a date (YYYY-MM-DD).' })
  from?: string;

  @ApiPropertyOptional({ example: '2026-11-30', description: 'Custom range end (Dhaka day)' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'to must be a date (YYYY-MM-DD).' })
  to?: string;
}

export class DashboardQueryDto {
  @ApiPropertyOptional({ enum: DASHBOARD_PRESETS, default: '7d' })
  @IsOptional()
  @IsIn(DASHBOARD_PRESETS)
  preset?: DashboardPreset;

  @ApiPropertyOptional({ example: '2026-11-01', description: 'Custom range start (Dhaka day)' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'from must be a date (YYYY-MM-DD).' })
  from?: string;

  @ApiPropertyOptional({ example: '2026-11-30', description: 'Custom range end (Dhaka day)' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'to must be a date (YYYY-MM-DD).' })
  to?: string;
}
