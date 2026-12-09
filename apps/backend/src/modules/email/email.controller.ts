import { Body, Controller, Delete, Get, Header, Post, Put } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AdminUser, EmailSettingsView } from '@ehans/shared';
import { AdminOnly, CurrentAdmin } from '../auth/admin.guard.js';
import { EmailSettingsDto } from './dto/email.dto.js';
import { EmailService } from './email.service.js';

/** Settings → Email (section `settings`). */
@ApiTags('admin-email')
@Controller('admin/email')
export class EmailController {
  constructor(private readonly email: EmailService) {}

  @Get()
  @AdminOnly('settings')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Email settings (password hidden) and the last send result' })
  @ApiOkResponse()
  view(): Promise<EmailSettingsView> {
    return this.email.view();
  }

  @Put()
  @AdminOnly('settings')
  @ApiOperation({ summary: 'Save the SMTP mailbox, recipients and which emails go out' })
  save(
    @Body() body: EmailSettingsDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<EmailSettingsView> {
    return this.email.save(body, admin);
  }

  @Delete('password')
  @AdminOnly('settings')
  @ApiOperation({ summary: 'Forget the saved mailbox password (emails stop)' })
  removePassword(@CurrentAdmin() admin: AdminUser): Promise<EmailSettingsView> {
    return this.email.removePassword(admin);
  }

  @Post('test')
  @AdminOnly('settings')
  @ApiOperation({ summary: 'Send a test email to the recipients with the saved settings' })
  test(@CurrentAdmin() admin: AdminUser): Promise<EmailSettingsView> {
    return this.email.test(admin);
  }
}
