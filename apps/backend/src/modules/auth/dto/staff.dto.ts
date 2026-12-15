import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ADMIN_PASSWORD_MIN,
  ADMIN_SECTIONS,
  type AdminPasswordInput,
  type AdminPermissions,
  type AdminProfileInput,
  type StaffInput,
  type StaffRoleInput,
} from '@ehans/shared';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
  registerDecorator,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const lower = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

/** { section: "view" | "manage" } with known sections only. */
function IsPermissionMap() {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name: 'isPermissionMap',
      target: object.constructor,
      propertyName,
      options: { message: 'Choose view or manage for each section.' },
      validator: {
        validate: (value: unknown) =>
          !!value &&
          typeof value === 'object' &&
          !Array.isArray(value) &&
          Object.entries(value).every(
            ([k, v]) =>
              (ADMIN_SECTIONS as readonly string[]).includes(k) && (v === 'view' || v === 'manage'),
          ),
      },
    });
}

export class StaffInputDto implements StaffInput {
  @ApiProperty({ maxLength: 100 })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Enter a name.' })
  @MaxLength(100)
  name: string;

  @ApiProperty({ example: 'staff@example.com' })
  @Transform(lower)
  @IsEmail({}, { message: 'Enter a valid email address.' })
  @MaxLength(254)
  email: string;

  @ApiPropertyOptional({
    nullable: true,
    description: `At least ${ADMIN_PASSWORD_MIN} characters; null when editing = keep`,
  })
  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== '')
  @IsString()
  @MinLength(ADMIN_PASSWORD_MIN, {
    message: `The password must be at least ${ADMIN_PASSWORD_MIN} characters.`,
  })
  @MaxLength(200)
  password: string | null;

  @ApiProperty({ example: { orders: 'manage', products: 'view' } })
  @IsObject()
  @IsPermissionMap()
  permissions: AdminPermissions;
}

export class AdminProfileDto implements AdminProfileInput {
  @ApiProperty({ maxLength: 100 })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Enter your name.' })
  @MaxLength(100)
  name: string;

  @ApiProperty()
  @Transform(lower)
  @IsEmail({}, { message: 'Enter a valid email address.' })
  @MaxLength(254)
  email: string;
}

export class AdminPasswordDto implements AdminPasswordInput {
  @ApiProperty()
  @IsString()
  @MinLength(1, { message: 'Enter your current password.' })
  @MaxLength(200)
  currentPassword: string;

  @ApiProperty({ minLength: ADMIN_PASSWORD_MIN })
  @IsString()
  @MinLength(ADMIN_PASSWORD_MIN, {
    message: `The new password must be at least ${ADMIN_PASSWORD_MIN} characters.`,
  })
  @MaxLength(200)
  newPassword: string;
}

/** A staff invite link's token (43 base64url characters). */
export class InviteTokenParamDto {
  @ApiProperty()
  @Matches(/^[A-Za-z0-9_-]{43}$/, { message: 'This invite link is not valid.' })
  token: string;
}

/** The invited member sets their password. */
export class AcceptInviteDto {
  @ApiProperty()
  @Matches(/^[A-Za-z0-9_-]{43}$/, { message: 'This invite link is not valid.' })
  token: string;

  @ApiProperty({ minLength: ADMIN_PASSWORD_MIN })
  @IsString()
  @MinLength(ADMIN_PASSWORD_MIN, {
    message: `The password must be at least ${ADMIN_PASSWORD_MIN} characters.`,
  })
  @MaxLength(200)
  password: string;
}

export class StaffIdParamDto {
  @ApiProperty()
  @IsUUID()
  id: string;
}

/** Settings → Roles & access: a role (name + section permissions). */
export class StaffRoleDto implements StaffRoleInput {
  @ApiProperty({ maxLength: 40 })
  @Transform(trim)
  @IsString()
  @MinLength(1, { message: 'Enter a role name.' })
  @MaxLength(40)
  name: string;

  @ApiProperty({ example: { orders: 'manage', products: 'view' } })
  @IsObject()
  @IsPermissionMap()
  permissions: AdminPermissions;
}

export class MemberRoleDto {
  @ApiPropertyOptional({ nullable: true, description: 'null = keep the permissions, no role' })
  @IsOptional()
  @IsUUID()
  roleId: string | null;
}

export class MemberAccessDto {
  @ApiProperty({ description: "true = can't sign in (signed out everywhere)" })
  @IsBoolean()
  paused: boolean;
}
