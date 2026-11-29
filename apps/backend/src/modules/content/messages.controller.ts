import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import {
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import type { AdminUser, MessagesPage } from '@ehans/shared';
import type { Request } from 'express';
import { AdminOnly, CurrentAdmin } from '../auth/admin.guard.js';
import {
  ContactMessageDto,
  MessageIdParamDto,
  MessagesQueryDto,
  MessageUpdateDto,
} from './dto/messages.dto.js';
import { MessagesService } from './messages.service.js';

@ApiTags('content: messages')
@Controller()
export class MessagesController {
  constructor(private readonly messages: MessagesService) {}

  @Post('contact')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'The storefront contact form' })
  @ApiNoContentResponse({ description: 'Saved for the team (Content → Messages)' })
  @ApiTooManyRequestsResponse({
    description: 'More than 5 messages in 10 minutes from one network',
  })
  async contact(@Body() body: ContactMessageDto, @Req() req: Request): Promise<void> {
    await this.messages.receive(body, req.ip);
  }

  @Get('admin/messages')
  @AdminOnly('content')
  @ApiOkResponse({ description: 'MessagesPage' })
  list(@Query() q: MessagesQueryDto): Promise<MessagesPage> {
    return this.messages.list(q.filter ?? 'inbox', q.q, q.page ?? 1);
  }

  @Patch('admin/messages/:id')
  @AdminOnly('content')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  @ApiOperation({ summary: 'Mark read / unread, archive / restore' })
  async update(
    @Param() { id }: MessageIdParamDto,
    @Body() body: MessageUpdateDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<void> {
    await this.messages.update(id, body, admin);
  }

  @Delete('admin/messages/:id')
  @AdminOnly('content')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  async remove(
    @Param() { id }: MessageIdParamDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<void> {
    await this.messages.remove(id, admin);
  }
}
