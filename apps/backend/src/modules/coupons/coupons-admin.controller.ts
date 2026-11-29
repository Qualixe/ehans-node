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
  Put,
  Query,
} from '@nestjs/common';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AdminCoupon } from '@ehans/shared';
import { AdminOnly } from '../auth/admin.guard.js';
import { CouponsService } from './coupons.service.js';
import {
  CouponActiveDto,
  CouponIdParamDto,
  CouponInputDto,
  ListCouponsQueryDto,
} from './dto/coupon.dto.js';

@ApiTags('admin: marketing')
@AdminOnly('marketing')
@Controller('admin/coupons')
export class CouponsAdminController {
  constructor(private readonly coupons: CouponsService) {}

  @Get()
  @ApiOperation({ summary: 'Coupons, newest first, with uses and taka given' })
  @ApiOkResponse({ description: 'AdminCoupon[]' })
  list(@Query() query: ListCouponsQueryDto): Promise<AdminCoupon[]> {
    return this.coupons.list(query.state ?? 'all', query.q);
  }

  @Get(':id')
  @ApiOkResponse({ description: 'AdminCoupon' })
  get(@Param() { id }: CouponIdParamDto): Promise<AdminCoupon> {
    return this.coupons.get(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a coupon' })
  @ApiOkResponse({ description: 'AdminCoupon' })
  create(@Body() body: CouponInputDto): Promise<AdminCoupon> {
    return this.coupons.create(body);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Edit a coupon' })
  @ApiOkResponse({ description: 'AdminCoupon' })
  update(@Param() { id }: CouponIdParamDto, @Body() body: CouponInputDto): Promise<AdminCoupon> {
    return this.coupons.update(id, body);
  }

  @Patch(':id/active')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  @ApiOperation({ summary: 'Switch a coupon on or off' })
  async setActive(@Param() { id }: CouponIdParamDto, @Body() body: CouponActiveDto): Promise<void> {
    await this.coupons.setActive(id, body.isActive);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  @ApiOperation({ summary: 'Delete a coupon no order has used' })
  async remove(@Param() { id }: CouponIdParamDto): Promise<void> {
    await this.coupons.remove(id);
  }
}
