import {
  Body,
  Controller,
  Get,
  Header,
  Logger,
  Put,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type AdminUser,
  type PanelSettings,
  type PublicStoreSettings,
  type StoreSettings,
  type TrackingSettings,
  publicStoreSettings,
} from '@ehans/shared';
import { AdminOnly, CurrentAdmin } from '../auth/admin.guard.js';
import { MAX_IMAGE_BYTES, type UploadedImage } from '../uploads/uploads.service.js';
import { BrandingService } from './branding.service.js';
import {
  BrandingDto,
  PanelSettingsDto,
  StoreSettingsDto,
  TrackingSettingsDto,
} from './dto/store-settings.dto.js';
import { SettingsService } from './settings.service.js';

@ApiTags('settings')
@Controller()
export class SettingsController {
  private readonly logger = new Logger(SettingsController.name);

  constructor(
    private readonly settings: SettingsService,
    private readonly branding: BrandingService,
  ) {}

  @Get('store/settings')
  @Header('Cache-Control', 'public, max-age=60')
  @ApiOperation({ summary: 'Store name, contact details, ordering status and delivery charges' })
  @ApiOkResponse({ description: 'PublicStoreSettings' })
  async publicSettings(): Promise<PublicStoreSettings> {
    return publicStoreSettings(await this.settings.store());
  }

  @Get('admin/settings/store')
  @AdminOnly('settings')
  @ApiOkResponse({ description: 'StoreSettings' })
  store(): Promise<StoreSettings> {
    return this.settings.store();
  }

  @Put('admin/settings/store')
  @AdminOnly('settings')
  @ApiOperation({ summary: 'Save Settings → Store settings' })
  @ApiOkResponse({ description: 'StoreSettings' })
  async saveStore(
    @Body() body: StoreSettingsDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<StoreSettings> {
    // a plain object with exactly the known fields (saved as JSON); branding is kept as is
    const current = await this.settings.store();
    const saved = await this.settings.setStore({
      logo: current.logo,
      favicon: current.favicon,
      name: body.name,
      phone: body.phone,
      whatsapp: body.whatsapp,
      email: body.email,
      address: body.address,
      status: body.status,
      deliveryInsideDhaka: body.deliveryInsideDhaka,
      deliveryOutsideDhaka: body.deliveryOutsideDhaka,
      aovTarget: body.aovTarget,
    });
    this.logger.log('store settings saved', { staffId: admin.id, status: saved.status });
    return saved;
  }

  @Put('admin/settings/branding')
  @AdminOnly('settings')
  @UseInterceptors(
    // a little over the limit so the services answer with their own message
    FileFieldsInterceptor(
      [
        { name: 'logo', maxCount: 1 },
        { name: 'favicon', maxCount: 1 },
      ],
      { limits: { fileSize: MAX_IMAGE_BYTES + 1, files: 2 } },
    ),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Settings → Branding: upload or reset the logo and the browser-tab icon',
  })
  @ApiOkResponse({ description: 'StoreSettings' })
  async saveBranding(
    @Body() body: BrandingDto,
    @UploadedFiles() files: { logo?: UploadedImage[]; favicon?: UploadedImage[] } = {},
    @CurrentAdmin() admin: AdminUser,
  ): Promise<StoreSettings> {
    const saved = await this.branding.update({
      logo: files.logo?.[0],
      favicon: files.favicon?.[0],
      resetLogo: body.resetLogo,
      resetFavicon: body.resetFavicon,
    });
    this.logger.log('branding saved', { staffId: admin.id });
    return saved;
  }

  @Get('admin/settings/panel')
  @AdminOnly('orders')
  @ApiOperation({ summary: 'Order panel settings: advance number and message, quick notes' })
  @ApiOkResponse({ description: 'PanelSettings' })
  panel(): Promise<PanelSettings> {
    return this.settings.panel();
  }

  @Put('admin/settings/panel')
  @AdminOnly('settings')
  @ApiOperation({ summary: 'Save the order panel settings' })
  @ApiOkResponse({ description: 'PanelSettings' })
  async savePanel(
    @Body() body: PanelSettingsDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<PanelSettings> {
    const saved = await this.settings.setPanel({
      payNumber: body.payNumber,
      advanceMessage: body.advanceMessage,
      quickNotes: body.quickNotes,
    });
    this.logger.log('panel settings saved', { staffId: admin.id });
    return saved;
  }

  @Get('store/tracking')
  @Header('Cache-Control', 'public, max-age=60')
  @ApiOperation({ summary: 'Pixel IDs the storefront loads (public by nature)' })
  @ApiOkResponse({ description: 'TrackingSettings' })
  publicTracking(): Promise<TrackingSettings> {
    return this.settings.tracking();
  }

  @Get('admin/settings/tracking')
  @AdminOnly('marketing')
  @ApiOkResponse({ description: 'TrackingSettings' })
  tracking(): Promise<TrackingSettings> {
    return this.settings.tracking();
  }

  @Put('admin/settings/tracking')
  @AdminOnly('marketing')
  @ApiOperation({ summary: 'Save Marketing → Pixels & tracking' })
  @ApiOkResponse({ description: 'TrackingSettings' })
  async saveTracking(
    @Body() body: TrackingSettingsDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<TrackingSettings> {
    const saved = await this.settings.setTracking({
      facebookPixelId: body.facebookPixelId ?? null,
      googleTagId: body.googleTagId ?? null,
      tiktokPixelId: body.tiktokPixelId ?? null,
    });
    this.logger.log('tracking settings saved', {
      staffId: admin.id,
      facebook: Boolean(saved.facebookPixelId),
      google: Boolean(saved.googleTagId),
      tiktok: Boolean(saved.tiktokPixelId),
    });
    return saved;
  }
}
