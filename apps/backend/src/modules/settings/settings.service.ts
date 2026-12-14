import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import {
  DEFAULT_FOOTER,
  DEFAULT_HOME_CONTENT,
  DEFAULT_PANEL_SETTINGS,
  DEFAULT_SECURITY,
  DEFAULT_SEO,
  DEFAULT_STORE_SETTINGS,
  DEFAULT_TRACKING,
  META_PURCHASE_TRIGGERS,
  DEFAULT_POST_OFFER_SETTINGS,
  POST_OFFER_BADGE_MAX,
  POST_OFFER_PERCENT_BOUNDS,
  type PostOfferSettings,
  type FooterContent,
  DEFAULT_STORE_MENU,
  type StoreMenu,
  type HomeContent,
  type MetaPurchaseTrigger,
  type PanelSettings,
  type SecuritySettings,
  type SeoSettings,
  type StoreSettings,
  type TrackingSettings,
} from '@ehans/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuthService } from '../auth/auth.service.js';

/** Marketing → Tracking: Meta Conversions API (the token never leaves the server). */
export interface MetaCapiSettings {
  enabled: boolean;
  token: string | null;
  testCode: string;
  purchaseTrigger: MetaPurchaseTrigger;
}

const CACHE_MS = 30_000;

/** Store-wide settings saved from the admin (app_settings, one JSON value per key). */
@Injectable()
export class SettingsService implements OnModuleInit {
  private readonly logger = new Logger(SettingsService.name);
  private cache = new Map<string, { value: unknown; at: number }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  /** Two-step login rule and the store name (authenticator label) live here; auth needs them. */
  async onModuleInit(): Promise<void> {
    await this.pushToAuth();
  }

  /** Never fails startup: when the database can't be read yet, it tries again in 30 s. */
  private async pushToAuth(): Promise<void> {
    try {
      const [security, store] = await Promise.all([this.security(), this.store()]);
      this.auth.configureTwoFactor({
        issuer: store.name,
        requiredForStaff: security.twoFactorStaff,
      });
      this.auth.configureLoginLimits(security);
    } catch (error) {
      this.logger.warn('could not load the two-step login rule, retrying', {
        error: error instanceof Error ? error.message : String(error),
      });
      setTimeout(() => void this.pushToAuth(), 30_000).unref();
    }
  }

  async get<T extends object>(key: string, defaults: T): Promise<T> {
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.value as T;
    const row = await this.prisma.appSetting.findUnique({ where: { key } });
    const value = {
      ...defaults,
      ...(row?.value && typeof row.value === 'object' ? (row.value as object) : {}),
    } as T;
    this.cache.set(key, { value, at: Date.now() });
    return value;
  }

  async set<T extends object>(key: string, value: T): Promise<T> {
    await this.prisma.appSetting.upsert({
      where: { key },
      create: { key, value: value as Prisma.InputJsonValue },
      update: { value: value as Prisma.InputJsonValue },
    });
    this.cache.set(key, { value, at: Date.now() });
    return value;
  }

  /** Order protection rules (Fraud & security). */
  security(): Promise<SecuritySettings> {
    return this.get('security', DEFAULT_SECURITY);
  }

  async setSecurity(value: SecuritySettings): Promise<SecuritySettings> {
    const saved = await this.set('security', value);
    this.auth.configureTwoFactor({ requiredForStaff: saved.twoFactorStaff });
    this.auth.configureLoginLimits(saved);
    return saved;
  }

  /** Contact details, online ordering switch, delivery charges (Settings → Store settings). */
  store(): Promise<StoreSettings> {
    return this.get('store', DEFAULT_STORE_SETTINGS);
  }

  async setStore(value: StoreSettings): Promise<StoreSettings> {
    const saved = await this.set('store', value);
    this.auth.configureTwoFactor({ issuer: saved.name });
    return saved;
  }

  /** Order panel: advance-request number and message, team quick notes (admin only). */
  panel(): Promise<PanelSettings> {
    return this.get('panel', DEFAULT_PANEL_SETTINGS);
  }

  setPanel(value: PanelSettings): Promise<PanelSettings> {
    return this.set('panel', value);
  }

  /** Marketing → Pixels & tracking (public IDs only). */
  tracking(): Promise<TrackingSettings> {
    return this.get('tracking', DEFAULT_TRACKING);
  }

  setTracking(value: TrackingSettings): Promise<TrackingSettings> {
    return this.set('tracking', value);
  }

  /** Marketing → SEO (public: titles, verification codes, structured data, redirects). */
  seo(): Promise<SeoSettings> {
    return this.get('seo', DEFAULT_SEO);
  }

  setSeo(value: SeoSettings): Promise<SeoSettings> {
    return this.set('seo', value);
  }

  /** Marketing → Meta Conversions API (the token stays on the server). */
  async metaCapi(): Promise<MetaCapiSettings> {
    const saved = await this.get<Partial<MetaCapiSettings>>('meta_capi', {});
    return {
      enabled: saved.enabled ?? false,
      token: saved.token ?? null,
      testCode: saved.testCode ?? '',
      // older saves have no timing: Purchase at once, as before
      purchaseTrigger: META_PURCHASE_TRIGGERS.includes(saved.purchaseTrigger as MetaPurchaseTrigger)
        ? (saved.purchaseTrigger as MetaPurchaseTrigger)
        : 'placed',
    };
  }

  setMetaCapi(value: MetaCapiSettings) {
    return this.set('meta_capi', value);
  }

  /** Marketing → Discounts → Thank-you offer (defaults: on, 50 %, automatic product, packs). */
  async postOffer(): Promise<PostOfferSettings> {
    const saved = await this.get<Partial<PostOfferSettings>>('post_offer', {});
    const percent = Number(saved.percent);
    return {
      enabled: saved.enabled ?? DEFAULT_POST_OFFER_SETTINGS.enabled,
      percent:
        Number.isInteger(percent) &&
        // 0 = no extra discount (the product's own Bundle & Save / compare-at saving)
        (percent === 0 || percent >= POST_OFFER_PERCENT_BOUNDS.min) &&
        percent <= POST_OFFER_PERCENT_BOUNDS.max
          ? percent
          : DEFAULT_POST_OFFER_SETTINGS.percent,
      productId: typeof saved.productId === 'string' ? saved.productId : null,
      packs: saved.packs ?? DEFAULT_POST_OFFER_SETTINGS.packs,
      badge:
        typeof saved.badge === 'string' && saved.badge.trim()
          ? saved.badge.trim().slice(0, POST_OFFER_BADGE_MAX)
          : DEFAULT_POST_OFFER_SETTINGS.badge,
    };
  }

  setPostOffer(value: PostOfferSettings) {
    return this.set('post_offer', value);
  }

  /** Content → Home banners / Featured collections. */
  homeContent(): Promise<HomeContent> {
    return this.get('home', DEFAULT_HOME_CONTENT);
  }

  setHomeContent(value: HomeContent): Promise<HomeContent> {
    return this.set('home', value);
  }

  /** Content → Footer. */
  footer(): Promise<FooterContent> {
    return this.get('footer', DEFAULT_FOOTER);
  }

  setFooter(value: FooterContent): Promise<FooterContent> {
    return this.set('footer', value);
  }

  /** Content → Menu: header links, "All Categories" and the search box texts. */
  storeMenu(): Promise<StoreMenu> {
    return this.get('menu', DEFAULT_STORE_MENU);
  }

  setStoreMenu(value: StoreMenu): Promise<StoreMenu> {
    return this.set('menu', value);
  }
}
