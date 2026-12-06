import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { ProductReviewsPage } from '@ehans/shared';
import type { Request } from 'express';
import { ProductReviewsQueryDto, ReviewInputDto } from './dto/reviews.dto.js';
import { ReviewsService } from './reviews.service.js';

@ApiTags('catalog')
@Controller('catalog/products/:slug/reviews')
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Get()
  @ApiOperation({ summary: "A product's approved reviews, 5 per page, with the star breakdown" })
  @ApiOkResponse({ description: 'ProductReviewsPage' })
  list(
    @Param('slug') slug: string,
    @Query() q: ProductReviewsQueryDto,
  ): Promise<ProductReviewsPage> {
    return this.reviews.list(slug, q.sort ?? 'recent', q.page ?? 1);
  }

  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Saved; shown once staff approve it' })
  @ApiOperation({ summary: 'Write a review (3 per 10 minutes per network)' })
  async submit(
    @Param('slug') slug: string,
    @Body() body: ReviewInputDto,
    @Req() req: Request,
  ): Promise<void> {
    await this.reviews.submit(slug, body, req.ip);
  }
}
