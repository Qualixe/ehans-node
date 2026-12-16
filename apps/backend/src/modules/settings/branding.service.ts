import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { DEFAULT_FAVICON, DEFAULT_LOGO, type StoreSettings } from '@ehans/shared';
import { detectImage } from '../uploads/image-file.js';
import { type UploadedImage, UploadsService } from '../uploads/uploads.service.js';
import { SettingsService } from './settings.service.js';

/** The icon is small; a big file only slows every page's tab icon down. */
export const MAX_FAVICON_BYTES = 512 * 1024;

export interface BrandingChange {
  logo?: UploadedImage;
  /** PNG copy of an SVG / WebP logo for emails (drawn by the admin's browser); only with logo. */
  emailLogo?: UploadedImage;
  favicon?: UploadedImage;
  /** Go back to the bundled logo / icon. */
  resetLogo?: boolean;
  resetFavicon?: boolean;
}

/**
 * Settings → Branding: the store logo (header, footer, admin sign-in) and the browser-tab icon.
 * Files go to UPLOADS_DIR/branding; a replaced upload is deleted, the bundled defaults never are.
 */
@Injectable()
export class BrandingService {
  private readonly logger = new Logger(BrandingService.name);

  constructor(
    private readonly settings: SettingsService,
    private readonly uploads: UploadsService,
  ) {}

  async update(change: BrandingChange): Promise<StoreSettings> {
    if (change.favicon) {
      if (change.favicon.size > MAX_FAVICON_BYTES) {
        throw new BadRequestException(['The icon may not be greater than 512 kilobytes.']);
      }
      const image = detectImage(change.favicon.buffer);
      if (image?.width && image.height && image.width !== image.height) {
        throw new BadRequestException([
          `The icon must be square (this one is ${image.width} × ${image.height}). 512 × 512 works best.`,
        ]);
      }
    }

    const current = await this.settings.store();
    let logo = current.logo;
    let emailLogo = current.emailLogo;
    let favicon = current.favicon;

    if (change.logo) {
      if (change.emailLogo && detectImage(change.emailLogo.buffer)?.ext !== 'png') {
        throw new BadRequestException(['The email copy of the logo must be a PNG.']);
      }
      logo = (await this.uploads.storeImage(change.logo, 'branding', undefined, { svg: true }))
        .path;
      emailLogo = change.emailLogo
        ? (await this.uploads.storeImage(change.emailLogo, 'branding')).path
        : '';
    } else if (change.resetLogo) {
      logo = DEFAULT_LOGO;
      emailLogo = '';
    }
    if (change.favicon) {
      favicon = (await this.uploads.storeImage(change.favicon, 'branding', MAX_FAVICON_BYTES)).path;
    } else if (change.resetFavicon) {
      favicon = DEFAULT_FAVICON;
    }

    const saved = await this.settings.setStore({ ...current, logo, emailLogo, favicon });
    // the old logo / icon stay in Content → Files
    this.logger.log('branding updated', {
      logo: Boolean(change.logo || change.resetLogo),
      favicon: Boolean(change.favicon || change.resetFavicon),
    });
    return saved;
  }
}
