import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Req,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiConsumes,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { MAX_IMAGE_BYTES, type UploadedImage } from '../uploads/uploads.service.js';

// a little over the limit so the uploader answers with its own message
const avatarUpload = FileInterceptor('image', {
  limits: { fileSize: MAX_IMAGE_BYTES + 1, files: 1 },
});
import type {
  AdminUser,
  StaffInviteResult,
  StaffMember,
  StaffRole,
  TwoFactorSetup,
} from '@ehans/shared';
import {
  type AdminRequest,
  AdminOnly,
  CurrentAdmin,
  OwnerOnly,
  TwoStepSetupRoute,
} from './admin.guard.js';
import { AuthService } from './auth.service.js';
import { TwoFactorCodeDto } from './dto/login.dto.js';
import {
  AdminPasswordDto,
  AdminProfileDto,
  MemberAccessDto,
  MemberRoleDto,
  StaffIdParamDto,
  StaffInputDto,
  StaffRoleDto,
} from './dto/staff.dto.js';
import { StaffService } from './staff.service.js';

@ApiTags('admin: staff')
@Controller('admin/staff')
@OwnerOnly()
export class StaffController {
  constructor(
    private readonly staff: StaffService,
    private readonly auth: AuthService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'The owner and every staff member with their permissions' })
  @ApiOkResponse({ description: 'StaffMember[]' })
  list(): Promise<StaffMember[]> {
    return this.staff.list();
  }

  @Get(':id')
  @ApiOkResponse({ description: 'StaffMember' })
  get(@Param() { id }: StaffIdParamDto): Promise<StaffMember> {
    return this.staff.get(id);
  }

  @Post()
  @ApiOperation({
    summary: 'Invite a staff member (email + permissions); they set their password from the email',
  })
  @ApiOkResponse({ description: 'StaffInviteResult' })
  create(
    @Body() body: StaffInputDto,
    @CurrentAdmin() owner: AdminUser,
  ): Promise<StaffInviteResult> {
    return this.staff.create(body, owner);
  }

  @Post(':id/invite')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send a new invite link (the old one stops working)' })
  @ApiOkResponse({ description: 'StaffInviteResult' })
  resendInvite(
    @Param() { id }: StaffIdParamDto,
    @CurrentAdmin() owner: AdminUser,
  ): Promise<StaffInviteResult> {
    return this.staff.resendInvite(id, owner);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Edit a staff member; a new password signs them out everywhere' })
  @ApiOkResponse({ description: 'StaffMember' })
  update(
    @Param() { id }: StaffIdParamDto,
    @Body() body: StaffInputDto,
    @CurrentAdmin() owner: AdminUser,
  ): Promise<StaffMember> {
    return this.staff.update(id, body, owner);
  }

  @Put(':id/role')
  @ApiOperation({ summary: 'Roles & access: give a member a role (its permissions) or none' })
  @ApiOkResponse({ description: 'StaffMember' })
  setRole(
    @Param() { id }: StaffIdParamDto,
    @Body() body: MemberRoleDto,
    @CurrentAdmin() owner: AdminUser,
  ): Promise<StaffMember> {
    return this.staff.setMemberRole(id, body.roleId ?? null, owner);
  }

  @Put(':id/access')
  @ApiOperation({ summary: "Roles & access: switch a member's access off (signed out) or on" })
  @ApiOkResponse({ description: 'StaffMember' })
  setAccess(
    @Param() { id }: StaffIdParamDto,
    @Body() body: MemberAccessDto,
    @CurrentAdmin() owner: AdminUser,
  ): Promise<StaffMember> {
    return this.staff.setAccess(id, body.paused, owner);
  }

  @Post(':id/two-step-reset')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  @ApiOperation({ summary: "Turn off a member's two-step login (lost phone); signs them out" })
  async resetTwoStep(
    @Param() { id }: StaffIdParamDto,
    @CurrentAdmin() owner: AdminUser,
  ): Promise<void> {
    await this.staff.get(id);
    await this.auth.twoFactorReset(id);
    await this.staff.signOut(id, owner);
  }

  @Post(':id/sign-out')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign a staff member out of every device' })
  async signOut(
    @Param() { id }: StaffIdParamDto,
    @CurrentAdmin() owner: AdminUser,
  ): Promise<{ sessions: number }> {
    return { sessions: await this.staff.signOut(id, owner) };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  @ApiOperation({ summary: 'Remove a staff account' })
  async remove(@Param() { id }: StaffIdParamDto, @CurrentAdmin() owner: AdminUser): Promise<void> {
    await this.staff.remove(id, owner);
  }
}

/** Settings → Roles & access: named permission sets for staff (owner only). */
@ApiTags('admin: staff')
@Controller('admin/staff-roles')
@OwnerOnly()
export class StaffRolesController {
  constructor(private readonly staff: StaffService) {}

  @Get()
  @ApiOkResponse({ description: 'StaffRole[]' })
  list(): Promise<StaffRole[]> {
    return this.staff.roles();
  }

  @Post()
  @ApiOperation({ summary: 'Add a role' })
  @ApiOkResponse({ description: 'StaffRole[]' })
  create(@Body() body: StaffRoleDto, @CurrentAdmin() owner: AdminUser): Promise<StaffRole[]> {
    return this.staff.createRole(body, owner);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Rename a role or change its permissions (applied to its members)' })
  @ApiOkResponse({ description: 'StaffRole[]' })
  update(
    @Param() { id }: StaffIdParamDto,
    @Body() body: StaffRoleDto,
    @CurrentAdmin() owner: AdminUser,
  ): Promise<StaffRole[]> {
    return this.staff.updateRole(id, body, owner);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Remove a role (members keep their permissions)' })
  @ApiOkResponse({ description: 'StaffRole[]' })
  remove(@Param() { id }: StaffIdParamDto, @CurrentAdmin() owner: AdminUser): Promise<StaffRole[]> {
    return this.staff.removeRole(id, owner);
  }
}

/** My account: any signed-in admin changes their own name, email and password. */
@ApiTags('admin: staff')
@Controller('admin/account')
@AdminOnly()
export class AdminAccountController {
  constructor(
    private readonly staff: StaffService,
    private readonly auth: AuthService,
  ) {}

  @Post('two-step/setup')
  @TwoStepSetupRoute()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Two-step login: a new key for the authenticator app' })
  @ApiOkResponse({ description: 'TwoFactorSetup' })
  twoStepSetup(@CurrentAdmin() admin: AdminUser): Promise<TwoFactorSetup> {
    return this.auth.twoFactorSetup(admin);
  }

  @Post('two-step/confirm')
  @TwoStepSetupRoute()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  @ApiOperation({ summary: 'Two-step login: turn it on with a code from the app' })
  async twoStepConfirm(
    @Body() body: TwoFactorCodeDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<void> {
    await this.auth.twoFactorConfirm(admin, body.code);
  }

  @Post('two-step/disable')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  @ApiOperation({ summary: 'Two-step login: turn it off with a code from the app' })
  async twoStepDisable(
    @Body() body: TwoFactorCodeDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<void> {
    await this.auth.twoFactorDisable(admin, body.code);
  }

  @Put('profile')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  async profile(@Body() body: AdminProfileDto, @CurrentAdmin() admin: AdminUser): Promise<void> {
    await this.staff.updateProfile(admin, body);
  }

  @Post('avatar')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(avatarUpload)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload your profile photo (jpg, png or webp, 2 MB)' })
  @ApiOkResponse({ description: '{ avatar }' })
  async avatar(
    @UploadedFile() image: UploadedImage | undefined,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<{ avatar: string | null }> {
    if (!image) throw new BadRequestException(['Choose a photo.']);
    return this.staff.setAvatar(admin, image);
  }

  @Delete('avatar')
  @ApiOperation({ summary: 'Remove your profile photo (the cartoon face shows again)' })
  @ApiOkResponse({ description: '{ avatar: null }' })
  removeAvatar(@CurrentAdmin() admin: AdminUser): Promise<{ avatar: string | null }> {
    return this.staff.setAvatar(admin, null);
  }

  @Put('password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  @ApiOperation({ summary: 'Change your password (signs out your other devices)' })
  async password(
    @Body() body: AdminPasswordDto,
    @CurrentAdmin() admin: AdminUser,
    @Req() req: AdminRequest,
  ): Promise<void> {
    await this.staff.changePassword(admin, body, req.adminToken ?? '');
  }
}
