import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  AdminPage,
  AdminProductDetail,
  AdminProductRow,
  AdminProductSuggestions,
  MediaFileRow,
  MediaPage,
} from '@ehans/shared';
import { MEDIA_MAX_VIDEO_BYTES, MEDIA_UPLOAD_MAX_FILES } from '@ehans/shared';
import { AdminOnly } from '../../auth/admin.guard.js';
import { MediaQueryDto } from '../../uploads/media.dto.js';
import { MediaService } from '../../uploads/media.service.js';
import {
  MAX_IMAGE_BYTES,
  MAX_PRODUCT_IMAGE_BYTES,
  MAX_PRODUCT_VIDEO_BYTES,
  type UploadedImage,
  UploadsService,
} from '../../uploads/uploads.service.js';
import { IdParamDto } from './dto/category.dto.js';
import { ProductFormBodyDto } from './dto/product-input.dto.js';
import { ListAdminProductsQueryDto } from './dto/product-list.dto.js';
import { ProductFormService } from './product-form.service.js';
import { ProductsAdminService } from './products-admin.service.js';

// a little over the limit so the uploader can answer with glowy's message
const imageUploads = FilesInterceptor('images', 20, {
  limits: { fileSize: MAX_PRODUCT_IMAGE_BYTES + 1, files: 20 },
});

// the picker's "Add files" (Content → Files limits: images 4 MB, videos 40 MB)
const pickerUploads = FilesInterceptor('files', MEDIA_UPLOAD_MAX_FILES, {
  limits: { fileSize: MEDIA_MAX_VIDEO_BYTES + 1, files: MEDIA_UPLOAD_MAX_FILES },
});
const posterUpload = FileInterceptor('image', {
  // a little over the limit so the service answers with its own message
  limits: { fileSize: MAX_IMAGE_BYTES + 1, files: 1 },
});
const videoUpload = FileInterceptor('video', {
  limits: { fileSize: MAX_PRODUCT_VIDEO_BYTES + 1, files: 1 },
});

@ApiTags('admin: catalog')
@AdminOnly('products')
@Controller('admin/products')
export class ProductsAdminController {
  constructor(
    private readonly products: ProductsAdminService,
    private readonly form: ProductFormService,
    private readonly uploads: UploadsService,
    private readonly library: MediaService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Products, newest first, 20 per page (search, category, status)' })
  @ApiOkResponse({ description: 'AdminPage<AdminProductRow>' })
  list(@Query() query: ListAdminProductsQueryDto): Promise<AdminPage<AdminProductRow>> {
    return this.products.list({
      q: query.q,
      category: query.category,
      status: query.status,
      page: query.page ?? 1,
    });
  }

  @Get('suggestions')
  @ApiOperation({ summary: 'Existing vendors, types and tags, and the next product code' })
  @ApiOkResponse({ description: 'AdminProductSuggestions' })
  suggestions(): Promise<AdminProductSuggestions> {
    return this.form.suggestions();
  }

  @Post('videos')
  @UseInterceptors(videoUpload)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Upload a product video (MP4/WebM, 40 MB); save its path with the product form',
  })
  @ApiOkResponse({ description: '{ path }' })
  async uploadVideo(@UploadedFile() video?: UploadedImage): Promise<{ path: string }> {
    if (!video) throw new BadRequestException(['Choose a video file.']);
    return { path: await this.uploads.storeVideo(video) };
  }

  @Post('video-posters')
  @UseInterceptors(posterUpload)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary:
      "Upload a product video's cover (JPG/PNG/WebP): a picture, or a frame taken from the video",
  })
  @ApiOkResponse({ description: '{ path }' })
  async uploadVideoPoster(@UploadedFile() image?: UploadedImage): Promise<{ path: string }> {
    if (!image) throw new BadRequestException(['Choose a picture.']);
    return { path: (await this.uploads.storeImage(image, 'product-video-posters')).path };
  }

  @Get('media')
  @ApiOperation({ summary: 'Content → Files for the product form pickers (images or videos)' })
  @ApiOkResponse({ description: 'MediaPage' })
  media(@Query() q: MediaQueryDto): Promise<MediaPage> {
    return this.library.list(q);
  }

  @Post('media')
  @UseInterceptors(pickerUploads)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload to Content → Files from the product form picker' })
  @ApiOkResponse({ description: '{ items, errors }' })
  uploadMedia(
    @UploadedFiles() files: UploadedImage[] = [],
  ): Promise<{ items: MediaFileRow[]; errors: string[] }> {
    if (!files.length) throw new BadRequestException(['Choose at least one file.']);
    return this.library.upload(files);
  }

  @Get(':id')
  @ApiOkResponse({ description: 'AdminProductDetail' })
  detail(@Param() { id }: IdParamDto): Promise<AdminProductDetail> {
    return this.form.detail(id);
  }

  @Post()
  @UseInterceptors(imageUploads)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Create a product: `data` (AdminProductInput JSON) + `images` files' })
  async create(
    @Body() body: ProductFormBodyDto,
    @UploadedFiles() images: UploadedImage[] = [],
  ): Promise<{ id: string }> {
    return this.form.create(await this.form.parse(body.data), images);
  }

  @Put(':id')
  @UseInterceptors(imageUploads)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Update a product: `data` (AdminProductInput JSON) + new `images`' })
  async update(
    @Param() { id }: IdParamDto,
    @Body() body: ProductFormBodyDto,
    @UploadedFiles() images: UploadedImage[] = [],
  ): Promise<{ id: string }> {
    return this.form.update(id, await this.form.parse(body.data), images);
  }

  @Post(':id/duplicate')
  @ApiOperation({ summary: 'Duplicate a product as a Draft "(copy)" with stock 0' })
  @ApiOkResponse({ description: '{ id } of the copy' })
  duplicate(@Param() { id }: IdParamDto): Promise<{ id: string }> {
    return this.form.duplicate(id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a product and its uploaded images' })
  @ApiOkResponse({ description: '{ name }' })
  remove(@Param() { id }: IdParamDto): Promise<{ name: string }> {
    return this.products.remove(id);
  }
}
