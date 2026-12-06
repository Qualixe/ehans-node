import { Module } from '@nestjs/common';
import { MediaService } from './media.service.js';
import { UploadsService } from './uploads.service.js';

/**
 * Stores admin uploads (files served at /api/v1/uploads/*, see configure-app.ts) and keeps
 * Content → Files, the media library (MediaService; its screen is in the content module).
 */
@Module({
  providers: [UploadsService, MediaService],
  exports: [UploadsService, MediaService],
})
export class UploadsModule {}
