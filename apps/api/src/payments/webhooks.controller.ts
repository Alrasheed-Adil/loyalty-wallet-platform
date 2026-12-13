import { Controller, Headers, HttpCode, Post, RawBodyRequest, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { Public } from '../auth/decorators';
import { SIGNATURE_HEADER, TIMESTAMP_HEADER } from './webhook-signature';
import { WebhooksService } from './webhooks.service';

@ApiTags('webhooks')
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly webhooks: WebhooksService) {}

  /** The signature covers the exact bytes the gateway sent, so we verify the raw body, not the parsed JSON. */
  @Public()
  @Post('payments')
  @HttpCode(200)
  payments(
    @Req() req: RawBodyRequest<Request>,
    @Headers(SIGNATURE_HEADER) signature?: string,
    @Headers(TIMESTAMP_HEADER) timestamp?: string,
  ) {
    return this.webhooks.receive(req.rawBody?.toString('utf8') ?? '', signature, timestamp);
  }
}
