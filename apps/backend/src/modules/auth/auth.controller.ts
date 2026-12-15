import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Req } from '@nestjs/common';
import {
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type {
  AdminLoginChallenge,
  AdminLoginResponse,
  AdminUser,
  StaffInviteInfo,
} from '@ehans/shared';
import type { Request } from 'express';
import { AdminOnly, type AdminRequest, CurrentAdmin, TwoStepSetupRoute } from './admin.guard.js';
import { AuthService } from './auth.service.js';
import { LoginDto, LoginTwoFactorDto } from './dto/login.dto.js';
import { AcceptInviteDto, InviteTokenParamDto } from './dto/staff.dto.js';
import { StaffService } from './staff.service.js';

@ApiTags('admin: auth')
@Controller('admin/auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly staff: StaffService,
  ) {}

  @Get('invite/:token')
  @ApiOperation({ summary: 'Staff invite page: who the link is for (404 = expired or used)' })
  @ApiOkResponse({ description: 'StaffInviteInfo' })
  invite(@Param() { token }: InviteTokenParamDto): Promise<StaffInviteInfo> {
    return this.staff.inviteInfo(token);
  }

  @Post('invite')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  @ApiOperation({ summary: 'Staff invite: set the password (then sign in as usual)' })
  async acceptInvite(@Body() body: AcceptInviteDto): Promise<void> {
    await this.staff.acceptInvite(body.token, body.password);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Admin sign-in; returns an opaque session token' })
  @ApiOkResponse({ description: 'AdminLoginResponse' })
  @ApiUnauthorizedResponse({ description: 'Wrong email or password' })
  @ApiTooManyRequestsResponse({ description: 'Too many attempts for this email' })
  login(
    @Body() body: LoginDto,
    @Req() req: Request,
  ): Promise<AdminLoginResponse | AdminLoginChallenge> {
    return this.auth.login({
      email: body.email,
      password: body.password,
      remember: body.remember,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  @Post('login/two-step')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign-in step 2: the authenticator code (two-step login)' })
  @ApiOkResponse({ description: 'AdminLoginResponse' })
  @ApiUnauthorizedResponse({ description: 'Wrong code or the ticket expired' })
  loginTwoStep(@Body() body: LoginTwoFactorDto, @Req() req: Request): Promise<AdminLoginResponse> {
    return this.auth.loginTwoFactor(body.ticket, body.code, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  @Get('me')
  @AdminOnly()
  @TwoStepSetupRoute()
  @ApiOperation({ summary: 'The signed-in admin' })
  @ApiOkResponse({ description: 'AdminUser' })
  me(@CurrentAdmin() admin: AdminUser): AdminUser {
    return admin;
  }

  @Post('logout')
  @AdminOnly()
  @TwoStepSetupRoute()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Revoke the current session' })
  @ApiNoContentResponse()
  async logout(@Req() req: AdminRequest): Promise<void> {
    await this.auth.logout(req.adminToken ?? '');
  }
}
