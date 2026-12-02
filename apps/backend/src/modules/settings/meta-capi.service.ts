import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { FACEBOOK_PIXEL_ID } from '@ehans/shared';
import { SettingsService } from './settings.service.js';

const GRAPH = 'https://graph.facebook.com/v21.0';
const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

/**
 * Marketing → Tracking: Meta Conversions API. Sends the Purchase event from the server too, so
 * ad blockers and iPhone limits lose fewer sales. The event id is the order number, the same as
 * the browser pixel's, so Meta counts each sale once. Never blocks or fails an order.
 */
@Injectable()
export class MetaCapiService {
  private readonly logger = new Logger(MetaCapiService.name);

  constructor(private readonly settings: SettingsService) {}

  purchase(order: {
    number: string;
    total: number;
    phone: string;
    email: string | null;
    ip: string | null;
    sourceUrl: string | null;
  }): void {
    void this.send(order).catch((error: unknown) =>
      this.logger.warn('meta capi purchase failed', {
        number: order.number,
        error: error instanceof Error ? error.message : 'failed',
      }),
    );
  }

  private async send(order: {
    number: string;
    total: number;
    phone: string;
    email: string | null;
    ip: string | null;
    sourceUrl: string | null;
  }): Promise<void> {
    const [capi, ids] = await Promise.all([this.settings.metaCapi(), this.settings.tracking()]);
    const pixel = ids.facebookPixelId;
    if (!capi.enabled || !capi.token || !pixel || !FACEBOOK_PIXEL_ID.test(pixel)) return;
    const digits = order.phone.replace(/\D/g, '').replace(/^0/, '880');
    const body = {
      data: [
        {
          event_name: 'Purchase',
          event_time: Math.floor(Date.now() / 1000),
          event_id: order.number,
          action_source: 'website',
          ...(order.sourceUrl ? { event_source_url: order.sourceUrl } : {}),
          user_data: {
            ph: [sha256(digits)],
            ...(order.email ? { em: [sha256(order.email.trim().toLowerCase())] } : {}),
            ...(order.ip ? { client_ip_address: order.ip } : {}),
            country: [sha256('bd')],
          },
          custom_data: { currency: 'BDT', value: order.total, order_id: order.number },
        },
      ],
      ...(capi.testCode ? { test_event_code: capi.testCode } : {}),
    };
    const res = await fetch(`${GRAPH}/${pixel}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${capi.token}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      const json = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
      throw new Error(json?.error?.message ?? `HTTP ${res.status}`);
    }
    this.logger.log('meta capi purchase sent', { number: order.number });
  }
}
