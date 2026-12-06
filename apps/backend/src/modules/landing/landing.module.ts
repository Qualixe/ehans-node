import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { LandingController } from './landing.controller.js';
import { LandingService } from './landing.service.js';
import { LandingMediaUsage } from './landing-media-usage.js';

/** Landing pages (/lp/<slug>): admin screens, the public page, and the checkout check. */
@Module({
  imports: [AuthModule, CatalogModule, UploadsModule],
  controllers: [LandingController],
  providers: [LandingMediaUsage, LandingService],
  exports: [LandingService],
})
export class LandingModule {}
