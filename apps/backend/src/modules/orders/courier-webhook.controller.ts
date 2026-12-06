import { Controller, Header, Headers, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import { ApiExcludeEndpoint, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CourierWebhookService } from './courier-webhook.service.js';

/**
 * Pathao's webhook check expects this response header with this value: it is the fixed value
 * Pathao's own WooCommerce plugin sends (pathao-eng/courier-woocommerce-plugin, plugin-api.php).
 */
const PATHAO_INTEGRATION_HEADER = 'X-Pathao-Merchant-Webhook-Integration-Secret';
const PATHAO_INTEGRATION_VALUE = 'f3992ecc-59da-4cbe-a049-a13da2018d51';

/**
 * Courier webhooks (public, no admin session): Steadfast, Pathao and CarryBee push parcel
 * status here. Each is checked against the secret made on the Couriers page. The body is
 * the courier's own JSON, read field by field (not a DTO: the couriers decide its shape).
 */
@ApiTags('couriers')
@Controller('webhooks/couriers')
export class CourierWebhookController {
  constructor(private readonly hooks: CourierWebhookService) {}

  @Post('steadfast')
  @HttpCode(HttpStatus.OK)
  @ApiExcludeEndpoint()
  async steadfast(
    @Req() req: Request,
    @Headers('authorization') auth: string | undefined,
  ): Promise<{ status: string; result: string }> {
    this.hooks.authorize('steadfast', auth?.replace(/^Bearer\s+/i, ''));
    const update = CourierWebhookService.parse('steadfast', req.body);
    const result = update ? await this.hooks.apply('steadfast', update) : 'ignored';
    return { status: 'success', result };
  }

  @Post('pathao')
  @HttpCode(HttpStatus.ACCEPTED)
  @Header(PATHAO_INTEGRATION_HEADER, PATHAO_INTEGRATION_VALUE)
  @ApiExcludeEndpoint()
  async pathao(
    @Req() req: Request,
    @Headers('x-pathao-signature') signature: string | undefined,
  ): Promise<{ status: number; message: string }> {
    this.hooks.authorize('pathao', signature);
    const update = CourierWebhookService.parse('pathao', req.body);
    const result = update ? await this.hooks.apply('pathao', update) : 'accepted';
    return { status: 202, message: result };
  }

  @Post('carrybee')
  @HttpCode(HttpStatus.OK)
  @ApiExcludeEndpoint()
  async carrybee(
    @Req() req: Request,
    @Headers('x-carrybee-webhook-signature') signature: string | undefined,
  ): Promise<{ status: string }> {
    this.hooks.authorize('carrybee', signature);
    const update = CourierWebhookService.parse('carrybee', req.body);
    const result = update ? await this.hooks.apply('carrybee', update) : 'ignored';
    return { status: result };
  }
}
