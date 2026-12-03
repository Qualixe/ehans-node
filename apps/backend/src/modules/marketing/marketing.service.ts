import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import type {
  AdCampaignDto,
  AdCampaignInput,
  AdminUser,
  MarketingOverview,
  SmsAudience,
  SmsCampaignRow,
} from '@ehans/shared';
import { type AdCampaign, Prisma, type SmsCampaign } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AccountsService, dhakaToday } from '../accounts/accounts.service.js';
import { LandingService } from '../landing/landing.service.js';
import { addDays, startOfDay } from '../orders/dhaka-time.js';
import { OrderAudienceService } from '../orders/order-audience.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { SmsService } from '../sms/sms.service.js';

/** The gateway refuses everything after this many failures in a row (no balance, wrong key). */
const STOP_AFTER = 5;

/** Growth → Marketing: KPIs, ad campaigns recorded by the team, SMS campaigns. */
@Injectable()
export class MarketingService implements OnModuleInit {
  private readonly logger = new Logger(MarketingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audience: OrderAudienceService,
    private readonly accounts: AccountsService,
    private readonly landing: LandingService,
    private readonly settings: SettingsService,
    private readonly sms: SmsService,
  ) {}

  /** A campaign cut off by a restart is marked stopped (it is never resumed by itself). */
  async onModuleInit(): Promise<void> {
    try {
      await this.prisma.smsCampaign.updateMany({
        where: { state: 'sending' },
        data: {
          state: 'stopped',
          error: 'The server restarted while sending.',
          finishedAt: new Date(),
        },
      });
    } catch (error) {
      this.logger.warn('could not check unfinished sms campaigns', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  async overview(now = new Date()): Promise<MarketingOverview> {
    const from = addDays(startOfDay(now), -6);
    const [ads, money, tracking, pages, rows, audiences, smsReady, history, notContacted] =
      await Promise.all([
        this.audience.fromAds(from),
        this.accounts.dailyMoney(dhakaToday(from), dhakaToday(now)),
        this.settings.tracking(),
        this.landing.list(),
        this.prisma.adCampaign.findMany({ orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }] }),
        this.audience.audienceCounts(),
        this.sms.ready(),
        this.prisma.smsCampaign.findMany({ orderBy: { createdAt: 'desc' }, take: 20 }),
        this.audience.notContacted(),
      ]);
    const slugs = new Map(pages.map((p) => [p.id, p.slug]));
    return {
      kpis: {
        adSpend: [...money.values()].reduce((n, d) => n + d.ads, 0),
        adOrders: ads.orders,
        adValue: ads.value,
        facebookPixelSet: Boolean(tracking.facebookPixelId),
      },
      campaigns: rows.map((r) => toCampaign(r, slugs, ads.byLandingPage)),
      landingPages: pages.map((p) => ({ id: p.id, title: p.title, slug: p.slug })),
      audiences,
      smsReady,
      smsHistory: history.map(toSms),
      notContacted,
    };
  }

  // ---------------------------------------------------------------- ad campaigns

  async create(input: AdCampaignInput, admin: AdminUser): Promise<void> {
    const row = await this.prisma.adCampaign.create({ data: await this.data(input) });
    this.logger.log('ad campaign created', { campaignId: row.id, staffId: admin.id });
  }

  async update(id: string, input: AdCampaignInput, admin: AdminUser): Promise<void> {
    await this.prisma.adCampaign
      .update({ where: { id }, data: await this.data(input) })
      .catch(notFound);
    this.logger.log('ad campaign updated', { campaignId: id, staffId: admin.id });
  }

  async setActive(id: string, isActive: boolean, admin: AdminUser): Promise<void> {
    await this.prisma.adCampaign.update({ where: { id }, data: { isActive } }).catch(notFound);
    this.logger.log('ad campaign status', { campaignId: id, isActive, staffId: admin.id });
  }

  async remove(id: string, admin: AdminUser): Promise<void> {
    await this.prisma.adCampaign.delete({ where: { id } }).catch(notFound);
    this.logger.log('ad campaign deleted', { campaignId: id, staffId: admin.id });
  }

  private async data(input: AdCampaignInput) {
    const landingPageId = input.landingPageId ?? null;
    if (landingPageId && !(await this.landing.list()).some((p) => p.id === landingPageId)) {
      throw new BadRequestException(['Choose the landing page again.']);
    }
    return {
      name: input.name,
      landingPageId,
      isActive: input.isActive,
      dailyBudget: input.dailyBudget,
      spend: input.spend,
      clicks: input.clicks,
      orders: input.orders,
    };
  }

  // ---------------------------------------------------------------- SMS campaigns

  /** Starts sending in the background; the list shows the progress. One campaign at a time. */
  async sendSms(
    input: { audience: SmsAudience; message: string; expected: number },
    admin: AdminUser,
  ): Promise<SmsCampaignRow> {
    if (!(await this.sms.ready())) {
      throw new BadRequestException(['Add the BulkSMSBD key and sender ID in Settings → SMS.']);
    }
    const phones = (await this.audience.audiences())[input.audience];
    if (!phones.length) throw new BadRequestException(['There is nobody in this audience.']);
    // never more people than the sender saw and confirmed
    if (phones.length > input.expected) {
      throw new ConflictException([
        `This audience is now ${phones.length} people. Check the new number and send again.`,
      ]);
    }
    const message = await this.sms.fillStore(input.message);
    // under a lock, so two people pressing Send together start only one campaign
    const row = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('sms_campaign'))`;
      if (await tx.smsCampaign.count({ where: { state: 'sending' } })) {
        throw new ConflictException(['Another SMS campaign is still sending.']);
      }
      return tx.smsCampaign.create({
        data: {
          audience: input.audience,
          message,
          total: phones.length,
          createdByName: admin.name,
        },
      });
    });
    this.logger.log('sms campaign started', {
      campaignId: row.id,
      audience: input.audience,
      total: phones.length,
      staffId: admin.id,
    });
    void this.run(row.id, phones, message, admin);
    return toSms(row);
  }

  private async run(
    id: string,
    phones: string[],
    message: string,
    admin: AdminUser,
  ): Promise<void> {
    let sent = 0;
    let failed = 0;
    let streak = 0;
    let error: string | null = null;
    try {
      for (const phone of phones) {
        const r = await this.sms.sendCampaign(phone, message, admin);
        if (r.ok) {
          sent++;
          streak = 0;
        } else {
          failed++;
          streak++;
          error = r.error;
        }
        await this.prisma.smsCampaign.update({ where: { id }, data: { sent, failed } });
        if (streak >= STOP_AFTER) break;
      }
    } catch (e) {
      streak = STOP_AFTER;
      error = 'Sending stopped unexpectedly.';
      this.logger.error('sms campaign failed', {
        campaignId: id,
        error: e instanceof Error ? e.message : String(e),
      });
    }
    const stopped = streak >= STOP_AFTER;
    await this.prisma.smsCampaign
      .update({
        where: { id },
        data: {
          sent,
          failed,
          state: stopped ? 'stopped' : 'done',
          error: stopped ? (error?.slice(0, 300) ?? null) : null,
          finishedAt: new Date(),
        },
      })
      .catch(() => this.logger.error('sms campaign result not saved', { campaignId: id }));
    this.logger.log('sms campaign finished', { campaignId: id, sent, failed, stopped });
  }
}

function toCampaign(
  r: AdCampaign,
  slugs: Map<string, string>,
  counted: Map<string, number>,
): AdCampaignDto {
  return {
    id: r.id,
    name: r.name,
    landingPageId: r.landingPageId,
    landingSlug: r.landingPageId ? (slugs.get(r.landingPageId) ?? null) : null,
    isActive: r.isActive,
    dailyBudget: r.dailyBudget,
    spend: r.spend,
    clicks: r.clicks,
    orders: r.landingPageId ? (counted.get(r.landingPageId) ?? 0) : r.orders,
    ordersCounted: Boolean(r.landingPageId),
    updatedAt: r.updatedAt.toISOString(),
  };
}

function toSms(r: SmsCampaign): SmsCampaignRow {
  return {
    id: r.id,
    audience: r.audience as SmsAudience,
    message: r.message,
    total: r.total,
    sent: r.sent,
    failed: r.failed,
    state: r.state as SmsCampaignRow['state'],
    error: r.error,
    createdByName: r.createdByName,
    createdAt: r.createdAt.toISOString(),
  };
}

function notFound(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
    throw new NotFoundException('Campaign not found');
  }
  throw error;
}
