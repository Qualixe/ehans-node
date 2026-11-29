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
} from '@nestjs/common';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AdminContentPage, AdminUser, PublicPage } from '@ehans/shared';
import { AdminOnly, CurrentAdmin } from '../auth/admin.guard.js';
import { FaqIdParamDto, FaqMoveDto } from './dto/faqs.dto.js';
import { PageDto } from './dto/pages.dto.js';
import { PagesService } from './pages.service.js';

@ApiTags('content: pages')
@Controller()
export class PagesController {
  constructor(private readonly pages: PagesService) {}

  @Get('pages')
  @Header('Cache-Control', 'public, max-age=60')
  @ApiOperation({ summary: 'Live pages in Policies-page order (each also at /pages/<slug>)' })
  @ApiOkResponse({ description: 'PublicPage[]' })
  publicList(): Promise<PublicPage[]> {
    return this.pages.publicList();
  }

  @Get('admin/pages')
  @AdminOnly('content')
  @ApiOkResponse({ description: 'AdminContentPage[]' })
  list(): Promise<AdminContentPage[]> {
    return this.pages.list();
  }

  @Post('admin/pages')
  @AdminOnly('content')
  @ApiOkResponse({ description: 'AdminContentPage' })
  create(@Body() body: PageDto, @CurrentAdmin() admin: AdminUser): Promise<AdminContentPage> {
    return this.pages.create(body, admin);
  }

  @Put('admin/pages/:id')
  @AdminOnly('content')
  @ApiOkResponse({ description: 'AdminContentPage' })
  update(
    @Param() { id }: FaqIdParamDto,
    @Body() body: PageDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<AdminContentPage> {
    return this.pages.update(id, body, admin);
  }

  @Post('admin/pages/:id/move')
  @AdminOnly('content')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  async move(
    @Param() { id }: FaqIdParamDto,
    @Body() body: FaqMoveDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<void> {
    await this.pages.move(id, body.direction, admin);
  }

  @Delete('admin/pages/:id')
  @AdminOnly('content')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  async remove(@Param() { id }: FaqIdParamDto, @CurrentAdmin() admin: AdminUser): Promise<void> {
    await this.pages.remove(id, admin);
  }
}
