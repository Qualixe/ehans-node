import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  MEDIA_MAX_VIDEO_BYTES,
  MEDIA_UPLOAD_MAX_FILES,
  type MediaFileRow,
  type MediaPage,
} from '@ehans/shared';
import { AdminOnly } from '../auth/admin.guard.js';
import { MediaService } from '../uploads/media.service.js';
import type { UploadedImage } from '../uploads/uploads.service.js';
import {
  MediaDeleteDto,
  MediaIdParamDto,
  MediaQueryDto,
  MediaUpdateDto,
} from '../uploads/media.dto.js';

// a little over the video limit so the uploader answers with its own message per file
const libraryUploads = FilesInterceptor('files', MEDIA_UPLOAD_MAX_FILES, {
  limits: { fileSize: MEDIA_MAX_VIDEO_BYTES + 1, files: MEDIA_UPLOAD_MAX_FILES },
});

const replacement = FileInterceptor('file', {
  limits: { fileSize: MEDIA_MAX_VIDEO_BYTES + 1, files: 1 },
});

/** Content → Files: the media library (every uploaded image and video). */
@ApiTags('content: files')
@AdminOnly('content')
@Controller('admin/media')
export class MediaController {
  constructor(private readonly media: MediaService) {}

  @Get()
  @ApiOkResponse({ description: 'MediaPage (40 per page)' })
  list(@Query() q: MediaQueryDto): Promise<MediaPage> {
    return this.media.list(q);
  }

  @Post()
  @UseInterceptors(libraryUploads)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload images (JPG/PNG/WebP, 4 MB) and videos (MP4/WebM, 40 MB)' })
  @ApiOkResponse({ description: '{ items, errors }: files saved, and a message per file refused' })
  upload(
    @UploadedFiles() files: UploadedImage[] = [],
  ): Promise<{ items: MediaFileRow[]; errors: string[] }> {
    if (!files.length) throw new BadRequestException(['Choose at least one file.']);
    return this.media.upload(files);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Rename a file or change its alt text' })
  @ApiOkResponse({ description: 'MediaFileRow' })
  update(@Param() { id }: MediaIdParamDto, @Body() body: MediaUpdateDto): Promise<MediaFileRow> {
    return this.media.update(id, body);
  }

  @Post(':id/replace')
  @UseInterceptors(replacement)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary:
      'Replace a file: the new one takes its place everywhere it is used (name and alt kept)',
  })
  @ApiOkResponse({ description: 'MediaFileRow' })
  replace(
    @Param() { id }: MediaIdParamDto,
    @UploadedFile() file?: UploadedImage,
  ): Promise<MediaFileRow> {
    if (!file) throw new BadRequestException(['Choose a file.']);
    return this.media.replace(id, file);
  }

  @Post('delete')
  @ApiOperation({ summary: 'Delete files that nothing uses (refused while any is in use)' })
  @ApiOkResponse({ description: '{ deleted }' })
  remove(@Body() body: MediaDeleteDto): Promise<{ deleted: number }> {
    return this.media.remove(body.ids);
  }
}
