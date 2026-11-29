import type { PublicStoreSettings } from '@ehans/shared';

/** wa.me link to the store's WhatsApp (Settings → Store settings), with an optional message. */
export const whatsappUrl = (store: Pick<PublicStoreSettings, 'whatsapp'>, text?: string) =>
  `https://wa.me/${store.whatsapp}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
