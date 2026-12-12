import { createHash } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { FACEBOOK_PIXEL_ID, type MetaPurchaseTrigger } from '@ehans/shared';
import { SettingsService } from './settings.service.js';

const GRAPH = 'https://graph.facebook.com/v21.0';
const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

export interface MetaPurchase {
  number: string;
  total: number;
  phone: string;
  email: string | null;
  ip: string | null;
  sourceUrl: string | null;
}

/**
 * Marketing → Tracking: Meta Conversions API. Sends the Purchase event from the server, so ad
 * blockers and iPhone limits lose fewer sales. The event id is the browser pixel's
 * ("order-<number>"), so Meta counts each sale once. When it is sent (order placed, confirmed or
 * delivered) is decided by the orders module (MetaPurchaseEvents), which also keeps it to once
 * per order. Never blocks or fails an order.
 */
@Injectable()
export class MetaCapiService {
  private readonly logger = new Logger(MetaCapiService.name);

  constructor(private readonly settings: SettingsService) {}

  /** null when Purchase can't go out from the server (switched off, no token or no pixel ID). */
  async readyTrigger(): Promise<MetaPurchaseTrigger | null> {
    const [capi, ids] = await Promise.all([this.settings.metaCapi(), this.settings.tracking()]);
    const pixel = ids.facebookPixelId;
    if (!capi.enabled || !capi.token || !pixel || !FACEBOOK_PIXEL_ID.test(pixel)) return null;
    return capi.purchaseTrigger;
  }

  /** Sends one Purchase; throws when Meta refuses it (the caller decides whether to retry). */
  async sendPurchase(order: MetaPurchase): Promise<void> {
    const [capi, ids] = await Promise.all([this.settings.metaCapi(), this.settings.tracking()]);
    const pixel = ids.facebookPixelId;
    if (!capi.enabled || !capi.token || !pixel || !FACEBOOK_PIXEL_ID.test(pixel)) {
      throw new Error('Conversions API is off');
    }
    const digits = order.phone.replace(/\D/g, '').replace(/^0/, '880');
    const body = {
      data: [
        {
          event_name: 'Purchase',
          event_time: Math.floor(Date.now() / 1000),
          // the browser pixel's eventID (lib/tracking.ts): Meta drops whichever arrives second
          event_id: `order-${order.number}`,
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
