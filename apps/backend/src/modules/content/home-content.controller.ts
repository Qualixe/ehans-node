import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Logger,
  Post,
  Put,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AdminUser, FooterContent, HomeContent, StoreMenu } from '@ehans/shared';
import { AdminOnly, CurrentAdmin } from '../auth/admin.guard.js';
import { CatalogService } from '../catalog/catalog.service.js';
import { SettingsService } from '../settings/settings.service.js';
import {
  MAX_PRODUCT_IMAGE_BYTES,
  type UploadedImage,
  UploadsService,
} from '../uploads/uploads.service.js';
import { FooterDto, HomeContentDto } from './dto/home-content.dto.js';
import { StoreMenuDto } from './dto/store-menu.dto.js';

const imageUpload = FileInterceptor('image', {
  limits: { fileSize: MAX_PRODUCT_IMAGE_BYTES + 1, files: 1 },
});

/**
 * Content → Home banners / Featured collections, Footer and Menu (store-wide settings), plus the
 * image upload their editors use. Thin enough to keep the logic here (settings are the store).
 */
@ApiTags('content: home & footer')
@Controller()
export class HomeContentController {
  private readonly logger = new Logger(HomeContentController.name);

  constructor(
    private readonly settings: SettingsService,
    private readonly catalog: CatalogService,
    private readonly uploads: UploadsService,
  ) {}

  @Get('store/home-content')
  @Header('Cache-Control', 'public, max-age=60')
  @ApiOkResponse({ description: 'HomeContent' })
  homeContent(): Promise<HomeContent> {
    return this.settings.homeContent();
  }

  @Get('store/footer')
  @Header('Cache-Control', 'public, max-age=60')
  @ApiOkResponse({ description: 'FooterContent' })
  footer(): Promise<FooterContent> {
    return this.settings.footer();
  }

  @Get('admin/home-content')
  @AdminOnly('content')
  @ApiOkResponse({ description: 'HomeContent' })
  adminHomeContent(): Promise<HomeContent> {
    return this.settings.homeContent();
  }

  @Put('admin/home-content')
  @AdminOnly('content')
  @ApiOperation({ summary: 'Save hero slides, grid banners and the featured collection' })
  @ApiOkResponse({ description: 'HomeContent' })
  async saveHomeContent(
    @Body() body: HomeContentDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<HomeContent> {
    if (!(await this.catalog.collectionExists(body.featured.collection))) {
      throw new BadRequestException(['Choose the featured collection from the list.']);
    }
    const value: HomeContent = {
      heroSlides: body.heroSlides.map((s) => ({
        desktop: s.desktop,
        mobile: s.mobile ?? null,
        heading: s.heading,
        href: s.href,
      })),
      gridBanners: body.gridBanners.map((b) => ({
        desktop: b.desktop,
        mobile: b.mobile ?? null,
        title: b.title,
        text: b.text,
        href: b.href,
      })),
      featured: { collection: body.featured.collection, title: body.featured.title },
    };
    const saved = await this.settings.setHomeContent(value);
    // images taken off the banners stay in Content → Files
    this.logger.log('home content saved', { staffId: admin.id });
    return saved;
  }

  @Get('admin/footer')
  @AdminOnly('content')
  @ApiOkResponse({ description: 'FooterContent' })
  adminFooter(): Promise<FooterContent> {
    return this.settings.footer();
  }

  @Put('admin/footer')
  @AdminOnly('content')
  @ApiOkResponse({ description: 'FooterContent' })
  async saveFooter(
    @Body() body: FooterDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<FooterContent> {
    const value: FooterContent = {
      aboutText: body.aboutText,
      columns: body.columns.map((c) => ({
        title: c.title,
        links: c.links.map((l) => ({ label: l.label, href: l.href })),
      })) as FooterContent['columns'],
    };
    const saved = await this.settings.setFooter(value);
    this.logger.log('footer saved', { staffId: admin.id });
    return saved;
  }

  @Get('store/menu')
  @Header('Cache-Control', 'public, max-age=60')
  @ApiOkResponse({ description: 'StoreMenu' })
  menu(): Promise<StoreMenu> {
    return this.settings.storeMenu();
  }

  @Get('admin/store-menu')
  @AdminOnly('content')
  @ApiOkResponse({ description: 'StoreMenu' })
  adminMenu(): Promise<StoreMenu> {
    return this.settings.storeMenu();
  }

  @Put('admin/store-menu')
  @AdminOnly('content')
  @ApiOperation({ summary: 'Save the header links, "All Categories" and the search box texts' })
  @ApiOkResponse({ description: 'StoreMenu' })
  async saveMenu(@Body() body: StoreMenuDto, @CurrentAdmin() admin: AdminUser): Promise<StoreMenu> {
    const link = (l: { label: string; href: string; image?: string | null }) => ({
      label: l.label,
      href: l.href,
      image: l.image ?? null,
    });
    const value: StoreMenu = {
      headerLinks: body.headerLinks.map((l) => ({ label: l.label, href: l.href })),
      groups: body.groups.map((g) => ({
        title: g.title,
        href: g.href,
        image: g.image ?? null,
        links: g.links.map(link),
      })),
      searchHints: body.searchHints,
      popularSearches: body.popularSearches,
      searchCategories: body.searchCategories.map(link),
    };
    const saved = await this.settings.setStoreMenu(value);
    // pictures taken off the menu stay in Content → Files
    this.logger.log('store menu saved', { staffId: admin.id });
    return saved;
  }

  @Post('admin/content-images')
  @AdminOnly('content')
  @UseInterceptors(imageUpload)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload a slide / banner / menu image (used once the page is saved)' })
  async upload(@UploadedFile() image?: UploadedImage): Promise<{ path: string }> {
    if (!image) throw new BadRequestException(['Choose an image.']);
    const stored = await this.uploads.storeImage(image, 'home', MAX_PRODUCT_IMAGE_BYTES);
    return { path: stored.path };
  }
}
