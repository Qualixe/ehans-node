import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { DeliveryOfferDto as DeliveryOfferView } from '@ehans/shared';
import { AdminOnly } from '../auth/admin.guard.js';
import { DeliveryOfferActiveDto, DeliveryOfferDto } from './dto/delivery-offer.dto.js';
import { DeliveryOffersService } from './delivery-offers.service.js';

@ApiTags('admin: delivery offers')
@AdminOnly('marketing')
@Controller('admin/delivery-offers')
export class DeliveryOffersController {
  constructor(private readonly offers: DeliveryOffersService) {}

  @Get()
  @ApiOperation({ summary: 'Delivery offers with their products and landing pages' })
  @ApiOkResponse({ description: 'DeliveryOfferDto[]' })
  list(): Promise<DeliveryOfferView[]> {
    return this.offers.list();
  }

  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  create(@Body() body: DeliveryOfferDto): Promise<void> {
    return this.offers.create(body);
  }

  @Put(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: DeliveryOfferDto): Promise<void> {
    return this.offers.update(id, body);
  }

  @Put(':id/active')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  setActive(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: DeliveryOfferActiveDto,
  ): Promise<void> {
    return this.offers.setActive(id, body.isActive);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.offers.remove(id);
  }
}
