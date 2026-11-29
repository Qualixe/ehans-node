import { Body, Controller, Get, Header, Logger, Put } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type AdminUser,
  type PublicStoreSettings,
  type StoreSettings,
  publicStoreSettings,
} from '@ehans/shared';
import { AdminOnly, CurrentAdmin } from '../auth/admin.guard.js';
import { StoreSettingsDto } from './dto/store-settings.dto.js';
import { SettingsService } from './settings.service.js';

@ApiTags('settings')
@Controller()
export class SettingsController {
  private readonly logger = new Logger(SettingsController.name);

  constructor(private readonly settings: SettingsService) {}

  @Get('store/settings')
  @Header('Cache-Control', 'public, max-age=60')
  @ApiOperation({ summary: 'Store name, contact details, ordering status and delivery charges' })
  @ApiOkResponse({ description: 'PublicStoreSettings' })
  async publicSettings(): Promise<PublicStoreSettings> {
    return publicStoreSettings(await this.settings.store());
  }

  @Get('admin/settings/store')
  @AdminOnly('settings')
  @ApiOkResponse({ description: 'StoreSettings' })
  store(): Promise<StoreSettings> {
    return this.settings.store();
  }

  @Put('admin/settings/store')
  @AdminOnly('settings')
  @ApiOperation({ summary: 'Save Settings → Store settings' })
  @ApiOkResponse({ description: 'StoreSettings' })
  async saveStore(
    @Body() body: StoreSettingsDto,
    @CurrentAdmin() admin: AdminUser,
  ): Promise<StoreSettings> {
    // a plain object with exactly the known fields (saved as JSON)
    const saved = await this.settings.setStore({
      name: body.name,
      phone: body.phone,
      whatsapp: body.whatsapp,
      email: body.email,
      address: body.address,
      status: body.status,
      deliveryInsideDhaka: body.deliveryInsideDhaka,
      deliveryOutsideDhaka: body.deliveryOutsideDhaka,
      aovTarget: body.aovTarget,
    });
    this.logger.log('store settings saved', { staffId: admin.id, status: saved.status });
    return saved;
  }
}
