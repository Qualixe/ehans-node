import {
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
} from '@nestjs/common';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AdminUser, StaffMember } from '@ehans/shared';
import { type AdminRequest, AdminOnly, CurrentAdmin, OwnerOnly } from './admin.guard.js';
import {
  AdminPasswordDto,
  AdminProfileDto,
  StaffIdParamDto,
  StaffInputDto,
} from './dto/staff.dto.js';
import { StaffService } from './staff.service.js';

@ApiTags('admin: staff')
@Controller('admin/staff')
@OwnerOnly()
export class StaffController {
  constructor(private readonly staff: StaffService) {}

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
  @ApiOperation({ summary: 'Add a staff member (email + password + permissions)' })
  @ApiOkResponse({ description: 'StaffMember' })
  create(@Body() body: StaffInputDto, @CurrentAdmin() owner: AdminUser): Promise<StaffMember> {
    return this.staff.create(body, owner);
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

/** My account: any signed-in admin changes their own name, email and password. */
@ApiTags('admin: staff')
@Controller('admin/account')
@AdminOnly()
export class AdminAccountController {
  constructor(private readonly staff: StaffService) {}

  @Put('profile')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  async profile(@Body() body: AdminProfileDto, @CurrentAdmin() admin: AdminUser): Promise<void> {
    await this.staff.updateProfile(admin, body);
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
