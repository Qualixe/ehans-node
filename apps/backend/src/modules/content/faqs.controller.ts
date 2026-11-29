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
import type { AdminFaq, AdminUser, PublicFaq } from '@ehans/shared';
import { AdminOnly, CurrentAdmin } from '../auth/admin.guard.js';
import { FaqDto, FaqIdParamDto, FaqMoveDto } from './dto/faqs.dto.js';
import { FaqsService } from './faqs.service.js';

@ApiTags('content: faqs')
@Controller()
export class FaqsController {
  constructor(private readonly faqs: FaqsService) {}

  @Get('faqs')
  @Header('Cache-Control', 'public, max-age=60')
  @ApiOperation({ summary: 'The FAQ page: live questions by tab, in order' })
  @ApiOkResponse({ description: 'PublicFaq[]' })
  publicList(): Promise<PublicFaq[]> {
    return this.faqs.publicList();
  }

  @Get('admin/faqs')
  @AdminOnly('content')
  @ApiOkResponse({ description: 'AdminFaq[]' })
  list(): Promise<AdminFaq[]> {
    return this.faqs.list();
  }

  @Post('admin/faqs')
  @AdminOnly('content')
  @ApiOkResponse({ description: 'AdminFaq' })
  create(@Body() body: FaqDto, @CurrentAdmin() admin: AdminUser): Promise<AdminFaq> {
    return this.faqs.create(body, admin);
  }

  @Put('admin/faqs/:id')
  @AdminOnly('content')
  @ApiOkResponse({ description: 'AdminFaq' })
  update(
    @Param() { id }: FaqIdParamDto,
    @Body() body: FaqDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<AdminFaq> {
    return this.faqs.update(id, body, admin);
  }

  @Post('admin/faqs/:id/move')
  @AdminOnly('content')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  @ApiOperation({ summary: 'Move a question up or down inside its tab' })
  async move(
    @Param() { id }: FaqIdParamDto,
    @Body() body: FaqMoveDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<void> {
    await this.faqs.move(id, body.direction, admin);
  }

  @Delete('admin/faqs/:id')
  @AdminOnly('content')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  async remove(@Param() { id }: FaqIdParamDto, @CurrentAdmin() admin: AdminUser): Promise<void> {
    await this.faqs.remove(id, admin);
  }
}
