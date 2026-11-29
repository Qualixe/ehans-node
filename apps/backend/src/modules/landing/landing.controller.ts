import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiConsumes,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { AdminLandingPage, AdminUser, PublicLandingPage } from '@ehans/shared';
import { AdminOnly, CurrentAdmin } from '../auth/admin.guard.js';
import { MAX_PRODUCT_IMAGE_BYTES, type UploadedImage } from '../uploads/uploads.service.js';
import { LandingIdParamDto, LandingPageDto, LandingSlugParamDto } from './dto/landing.dto.js';
import { LandingService } from './landing.service.js';

// a little over the limit so the uploader answers with its own message
const heroUpload = FileInterceptor('heroImage', {
  limits: { fileSize: MAX_PRODUCT_IMAGE_BYTES + 1, files: 1 },
});

@ApiTags('landing pages')
@Controller()
export class LandingController {
  constructor(private readonly landing: LandingService) {}

  @Get('landing/:slug')
  @Header('Cache-Control', 'public, max-age=60')
  @ApiOperation({ summary: 'A live landing page with its product' })
  @ApiOkResponse({ description: 'PublicLandingPage' })
  page(@Param() { slug }: LandingSlugParamDto): Promise<PublicLandingPage> {
    return this.landing.publicPage(slug);
  }

  @Get('admin/landing-pages')
  @AdminOnly('marketing')
  @ApiOkResponse({ description: 'AdminLandingPage[]' })
  list(): Promise<AdminLandingPage[]> {
    return this.landing.list();
  }

  @Get('admin/landing-pages/products')
  @AdminOnly('marketing')
  @ApiOperation({ summary: 'Products to choose from' })
  products() {
    return this.landing.products();
  }

  @Get('admin/landing-pages/:id')
  @AdminOnly('marketing')
  @ApiOkResponse({ description: 'AdminLandingPage' })
  get(@Param() { id }: LandingIdParamDto): Promise<AdminLandingPage> {
    return this.landing.get(id);
  }

  @Post('admin/landing-pages')
  @AdminOnly('marketing')
  @UseInterceptors(heroUpload)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Create a landing page (optional `heroImage` file)' })
  @ApiOkResponse({ description: 'AdminLandingPage' })
  create(
    @Body() body: LandingPageDto,
    @CurrentAdmin() admin: AdminUser,
    @UploadedFile() image?: UploadedImage,
  ): Promise<AdminLandingPage> {
    return this.landing.create(body, image, admin);
  }

  @Put('admin/landing-pages/:id')
  @AdminOnly('marketing')
  @UseInterceptors(heroUpload)
  @ApiConsumes('multipart/form-data')
  @ApiOkResponse({ description: 'AdminLandingPage' })
  update(
    @Param() { id }: LandingIdParamDto,
    @Body() body: LandingPageDto,
    @CurrentAdmin() admin: AdminUser,
    @UploadedFile() image?: UploadedImage,
  ): Promise<AdminLandingPage> {
    return this.landing.update(id, body, image, admin);
  }

  @Delete('admin/landing-pages/:id')
  @AdminOnly('marketing')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  async remove(
    @Param() { id }: LandingIdParamDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<void> {
    await this.landing.remove(id, admin);
  }
}
