import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { BrandingService } from './branding.service.js';
import { SettingsController } from './settings.controller.js';
import { MetaCapiService } from './meta-capi.service.js';
import { SettingsService } from './settings.service.js';
import { SettingsMediaUsage } from './settings-media-usage.js';

/** Store-wide admin settings: store details + delivery charges, security rules. */
@Module({
  imports: [AuthModule, UploadsModule],
  controllers: [SettingsController],
  providers: [SettingsMediaUsage, SettingsService, BrandingService, MetaCapiService],
  exports: [SettingsService, MetaCapiService],
})
export class SettingsModule {}
