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
  type MetaCapiView,
  type PublicTrackingSettings,
  type PanelSettings,
  type PublicStoreSettings,
  type StoreSettings,
  type SeoSettings,
  type TrackingSettings,
  publicStoreSettings,
} from '@ehans/shared';
import { AdminOnly, CurrentAdmin } from '../auth/admin.guard.js';
import { MAX_IMAGE_BYTES, type UploadedImage } from '../uploads/uploads.service.js';
import { BrandingService } from './branding.service.js';
import {
  BrandingDto,
  MetaCapiDto,
  PanelSettingsDto,
  SeoSettingsDto,
  StoreSettingsDto,
  TrackingSettingsDto,
} from './dto/store-settings.dto.js';
import { MetaCapiService } from './meta-capi.service.js';
import { SettingsService } from './settings.service.js';

@ApiTags('settings')
@Controller()
export class SettingsController {
  private readonly logger = new Logger(SettingsController.name);

  constructor(
    private readonly settings: SettingsService,
    private readonly branding: BrandingService,
    private readonly capi: MetaCapiService,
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
      emailLogo: current.emailLogo,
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
      quickBuy: body.quickBuy,
      buyNowButton: body.buyNowButton,
      bumpNote: body.bumpNote ?? current.bumpNote,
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
        { name: 'emailLogo', maxCount: 1 },
        { name: 'favicon', maxCount: 1 },
      ],
      { limits: { fileSize: MAX_IMAGE_BYTES + 1, files: 3 } },
    ),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Settings → Branding: upload or reset the logo and the browser-tab icon',
  })
  @ApiOkResponse({ description: 'StoreSettings' })
  async saveBranding(
    @Body() body: BrandingDto,
    @UploadedFiles()
    files: { logo?: UploadedImage[]; emailLogo?: UploadedImage[]; favicon?: UploadedImage[] } = {},
    @CurrentAdmin() admin: AdminUser,
  ): Promise<StoreSettings> {
    const saved = await this.branding.update({
      logo: files.logo?.[0],
      emailLogo: files.emailLogo?.[0],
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
      invoiceNote: body.invoiceNote,
    });
    this.logger.log('panel settings saved', { staffId: admin.id });
    return saved;
  }

  @Get('store/tracking')
  @Header('Cache-Control', 'public, max-age=60')
  @ApiOperation({ summary: 'Pixel IDs the storefront loads (public by nature)' })
  @ApiOkResponse({ description: 'PublicTrackingSettings' })
  async publicTracking(): Promise<PublicTrackingSettings> {
    const [ids, trigger] = await Promise.all([this.settings.tracking(), this.capi.readyTrigger()]);
    // a delayed Purchase is sent by the server only: the browser pixel must not send it at checkout
    return { ...ids, metaPurchaseDelayed: trigger !== null && trigger !== 'placed' };
  }

  @Get('admin/settings/tracking')
  @AdminOnly('marketing')
  @ApiOkResponse({ description: 'TrackingSettings' })
  tracking(): Promise<TrackingSettings> {
    return this.settings.tracking();
  }

  @Put('admin/settings/tracking')
  @AdminOnly('marketing')
  @ApiOperation({ summary: 'Save Settings → Pixels & tracking' })
  @ApiOkResponse({ description: 'TrackingSettings' })
  async saveTracking(
    @Body() body: TrackingSettingsDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<TrackingSettings> {
    const saved = await this.settings.setTracking({
      facebookPixelId: body.facebookPixelId ?? null,
      googleTagId: body.googleTagId ?? null,
      tiktokPixelId: body.tiktokPixelId ?? null,
      gtmId: body.gtmId ?? null,
      clarityId: body.clarityId ?? null,
    });
    this.logger.log('tracking settings saved', {
      staffId: admin.id,
      facebook: Boolean(saved.facebookPixelId),
      google: Boolean(saved.googleTagId),
      tiktok: Boolean(saved.tiktokPixelId),
    });
    return saved;
  }

  @Get('store/seo')
  @Header('Cache-Control', 'public, max-age=60')
  @ApiOperation({ summary: 'SEO: titles, verification codes, structured data, redirects (public)' })
  @ApiOkResponse({ description: 'SeoSettings' })
  publicSeo(): Promise<SeoSettings> {
    return this.settings.seo();
  }

  @Get('admin/settings/seo')
  @AdminOnly('marketing')
  @ApiOkResponse({ description: 'SeoSettings' })
  seo(): Promise<SeoSettings> {
    return this.settings.seo();
  }

  @Put('admin/settings/seo')
  @AdminOnly('marketing')
  @ApiOperation({ summary: 'Save Marketing → SEO' })
  @ApiOkResponse({ description: 'SeoSettings' })
  async saveSeo(
    @Body() body: SeoSettingsDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<SeoSettings> {
    const seen = new Set<string>();
    const saved = await this.settings.setSeo({
      title: body.title,
      description: body.description,
      keywords: body.keywords,
      googleVerification: body.googleVerification,
      bingVerification: body.bingVerification,
      shareImage: body.shareImage,
      schemaOrganization: body.schemaOrganization,
      schemaProduct: body.schemaProduct,
      schemaBreadcrumb: body.schemaBreadcrumb,
      // one rule per old link, never a link to itself
      redirects: body.redirects
        .filter((r) => {
          const key = r.from.toLowerCase();
          if (seen.has(key) || r.from === r.to) return false;
          seen.add(key);
          return true;
        })
        .map((r) => ({ from: r.from, to: r.to })),
    });
    this.logger.log('seo settings saved', { staffId: admin.id, redirects: saved.redirects.length });
    return saved;
  }

  @Get('admin/settings/meta-capi')
  @AdminOnly('marketing')
  @ApiOkResponse({ description: 'MetaCapiView' })
  async metaCapi(): Promise<MetaCapiView> {
    const c = await this.settings.metaCapi();
    return {
      enabled: c.enabled,
      tokenHint: c.token ? `••••${c.token.slice(-4)}` : null,
      testCode: c.testCode,
      purchaseTrigger: c.purchaseTrigger,
    };
  }

  @Put('admin/settings/meta-capi')
  @AdminOnly('marketing')
  @ApiOperation({ summary: 'Save the Meta Conversions API token (server-side Purchase events)' })
  @ApiOkResponse({ description: 'MetaCapiView' })
  async saveMetaCapi(
    @Body() body: MetaCapiDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<MetaCapiView> {
    const current = await this.settings.metaCapi();
    const token = body.token ?? current.token;
    await this.settings.setMetaCapi({
      enabled: body.enabled && Boolean(token),
      token,
      testCode: body.testCode,
      purchaseTrigger: body.purchaseTrigger,
    });
    this.logger.log('meta capi saved', {
      staffId: admin.id,
      enabled: body.enabled,
      purchaseTrigger: body.purchaseTrigger,
    });
    return this.metaCapi();
  }
}
