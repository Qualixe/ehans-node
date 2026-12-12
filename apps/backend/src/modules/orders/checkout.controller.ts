import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags, ApiTooManyRequestsResponse } from '@nestjs/swagger';
import type { CheckoutOtpSent, CheckoutQuote, OrderConfirmation, PlacedOrder } from '@ehans/shared';
import type { Request } from 'express';
import { bearerToken } from '../auth/admin.guard.js';
import { CustomerAuthService } from '../auth/customer-auth.service.js';
import { CheckoutOtpService } from './checkout-otp.service.js';
import { CheckoutService } from './checkout.service.js';
import { IncompleteService } from './incomplete.service.js';
import {
  CheckoutOtpDto,
  CheckoutQuoteDto,
  IncompleteCaptureDto,
  OrderNumberParamDto,
  OrderTokenQueryDto,
  PlaceOrderDto,
  PostOfferChoiceDto,
} from './dto/checkout.dto.js';

@ApiTags('checkout')
@Controller()
export class CheckoutController {
  constructor(
    private readonly checkout: CheckoutService,
    private readonly accounts: CustomerAuthService,
    private readonly incomplete: IncompleteService,
    private readonly otp: CheckoutOtpService,
  ) {}

  @Post('checkout/otp')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Fraud & security OTP: text a code to the shopper phone' })
  @ApiOkResponse({ description: 'CheckoutOtpSent' })
  @ApiTooManyRequestsResponse({ description: 'Asked again too soon or too often' })
  sendOtp(@Body() body: CheckoutOtpDto, @Req() req: Request): Promise<CheckoutOtpSent> {
    return this.otp.send(body.phone, req.ip);
  }

  @Post('checkout/quote')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Price a buy-now item or a cart (and the delivery charge for a district)',
  })
  @ApiOkResponse({ description: 'CheckoutQuote' })
  quote(@Body() body: CheckoutQuoteDto): Promise<CheckoutQuote> {
    return this.checkout.quote(body);
  }

  @Post('checkout/incomplete')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: "Save the shopper's half-filled order form (order panel 'Incomplete orders')",
  })
  async captureIncomplete(@Body() body: IncompleteCaptureDto, @Req() req: Request): Promise<void> {
    await this.incomplete.capture(body, req.ip);
  }

  @Post('orders')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Place a cash-on-delivery order (buy now or cart)' })
  @ApiOkResponse({ description: 'PlacedOrder: { number, token } for the confirmation link' })
  @ApiTooManyRequestsResponse({ description: 'More than 10 orders a minute from one network' })
  async place(@Body() body: PlaceOrderDto, @Req() req: Request): Promise<PlacedOrder> {
    // optional: a signed-in customer's order shows up under "My orders"
    const customer = await this.accounts.authenticate(bearerToken(req));
    return this.checkout.place(body, req.ip, customer?.id ?? null);
  }

  @Get('orders/:number')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: "The customer's order confirmation (needs the link's token)" })
  @ApiOkResponse({ description: 'OrderConfirmation' })
  confirmation(
    @Param() { number }: OrderNumberParamDto,
    @Query() { t }: OrderTokenQueryDto,
  ): Promise<OrderConfirmation> {
    return this.checkout.confirmation(number, t);
  }

  @Post('orders/:number/post-offer')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Thank-you page: add the offered product to this pending order' })
  @ApiOkResponse({ description: 'OrderConfirmation' })
  addPostOffer(
    @Param() { number }: OrderNumberParamDto,
    @Query() { t }: OrderTokenQueryDto,
    @Body() choice: PostOfferChoiceDto,
  ): Promise<OrderConfirmation> {
    return this.checkout.addPostOffer(number, t, {
      variantId: choice?.variantId ?? null,
      quantity: choice?.quantity,
    });
  }

  @Delete('orders/:number/post-offer')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Thank-you page: take the added offer back out' })
  @ApiOkResponse({ description: 'OrderConfirmation' })
  undoPostOffer(
    @Param() { number }: OrderNumberParamDto,
    @Query() { t }: OrderTokenQueryDto,
  ): Promise<OrderConfirmation> {
    return this.checkout.undoPostOffer(number, t);
  }

  @Post('orders/:number/post-offer/decline')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Thank-you page: "No, thanks" (the offer is not shown again)' })
  @ApiOkResponse({ description: 'OrderConfirmation' })
  declinePostOffer(
    @Param() { number }: OrderNumberParamDto,
    @Query() { t }: OrderTokenQueryDto,
  ): Promise<OrderConfirmation> {
    return this.checkout.declinePostOffer(number, t);
  }
}
