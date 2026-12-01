import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  type RawBodyRequest,
  Req,
} from '@nestjs/common';
import { ApiExcludeEndpoint, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type {
  AdminUser,
  InboxListPage,
  InboxMessageDto,
  InboxSettingsView,
  InboxThread,
} from '@ehans/shared';
import type { Request } from 'express';
import { AdminOnly, CurrentAdmin } from '../auth/admin.guard.js';
import {
  InboxIdParamDto,
  InboxListQueryDto,
  InboxReplyDto,
  InboxSettingsDto,
} from './dto/inbox.dto.js';
import { InboxService } from './inbox.service.js';

/** Meta's webhook (public): Messenger, Instagram and WhatsApp messages come in here. */
@ApiTags('inbox')
@Controller('webhooks/meta')
export class MetaWebhookController {
  constructor(private readonly inbox: InboxService) {}

  /** Meta's one-time check when the webhook is set up (hub.mode / hub.verify_token / hub.challenge). */
  @Get()
  @Header('Content-Type', 'text/plain')
  @ApiExcludeEndpoint()
  async verify(@Query() q: Record<string, string>): Promise<string> {
    const challenge = await this.inbox.verify(
      String(q['hub.mode'] ?? ''),
      String(q['hub.verify_token'] ?? ''),
      String(q['hub.challenge'] ?? '').slice(0, 200),
    );
    if (challenge === null) throw new ForbiddenException('Wrong verify token');
    return challenge;
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiExcludeEndpoint()
  async receive(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-hub-signature-256') signature: string | undefined,
  ): Promise<{ ok: true }> {
    const ok = await this.inbox.receive(req.rawBody, signature, req.body);
    if (!ok) throw new ForbiddenException('Bad signature');
    return { ok: true };
  }
}

/** Admin: the inbox (section `orders`) and Settings → Inbox (section `settings`). */
@ApiTags('admin: inbox')
@Controller('admin/inbox')
export class InboxController {
  constructor(private readonly inbox: InboxService) {}

  @Get()
  @AdminOnly('orders')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ description: 'InboxListPage' })
  list(@Query() q: InboxListQueryDto): Promise<InboxListPage> {
    return this.inbox.list({ channel: q.channel, q: q.q, unread: q.unread === '1' });
  }

  @Get('settings')
  @AdminOnly('settings')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Settings → Inbox (secrets hidden)' })
  settings(): Promise<InboxSettingsView> {
    return this.inbox.settingsView();
  }

  @Put('settings')
  @AdminOnly('settings')
  @ApiOperation({ summary: 'Save the Meta app secret, Page, Instagram and WhatsApp settings' })
  saveSettings(
    @Body() body: InboxSettingsDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<InboxSettingsView> {
    return this.inbox.saveSettings(body, admin);
  }

  @Post('settings/test')
  @AdminOnly('settings')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Check the saved tokens with Meta (nothing is sent)' })
  async test(): Promise<{ message: string }> {
    return { message: await this.inbox.test() };
  }

  @Get(':id')
  @AdminOnly('orders')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ description: 'InboxThread (opening marks it read)' })
  thread(@Param() { id }: InboxIdParamDto): Promise<InboxThread> {
    return this.inbox.thread(id);
  }

  @Post(':id/reply')
  @AdminOnly('orders')
  @ApiOperation({
    summary: 'Reply on the conversation’s channel (within 24 h of their last message)',
  })
  reply(
    @Param() { id }: InboxIdParamDto,
    @Body() body: InboxReplyDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<InboxMessageDto> {
    return this.inbox.reply(id, body.text, admin);
  }
}
