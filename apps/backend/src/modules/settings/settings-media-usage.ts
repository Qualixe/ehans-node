import { Injectable, type OnModuleInit } from '@nestjs/common';
import type { MediaUse } from '@ehans/shared';
import { type MediaReplacement, MediaService } from '../uploads/media.service.js';
import { SettingsService } from './settings.service.js';

/** Tells Content → Files that the store logo and browser-tab icon are in use. */
@Injectable()
export class SettingsMediaUsage implements OnModuleInit {
  constructor(
    private readonly settings: SettingsService,
    private readonly media: MediaService,
  ) {}

  onModuleInit(): void {
    this.media.registerUsage(
      'settings',
      () => this.find(),
      (from, to) => this.replace(from, to),
    );
  }

  /** "Replace file" in Files: the logo or the browser-tab icon. */
  private async replace(from: string, to: MediaReplacement): Promise<void> {
    const store = await this.settings.store();
    if (store.logo !== from && store.emailLogo !== from && store.favicon !== from) return;
    await this.settings.setStore({
      ...store,
      logo: store.logo === from ? to.path : store.logo,
      // a new logo makes the old email copy stale: emails fall back until the next Branding upload
      emailLogo: store.emailLogo === from ? to.path : store.logo === from ? '' : store.emailLogo,
      favicon: store.favicon === from ? to.path : store.favicon,
    });
  }

  private async find(): Promise<{ path: string; use: MediaUse }[]> {
    const store = await this.settings.store();
    const href = '/admin/settings/branding';
    return [
      { path: store.logo, use: { label: 'Store logo', href } },
      ...(store.emailLogo
        ? [{ path: store.emailLogo, use: { label: 'Store logo (email copy)', href } }]
        : []),
      { path: store.favicon, use: { label: 'Browser-tab icon', href } },
    ];
  }
}
