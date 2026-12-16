import { PushModule } from '../push/push.module.js';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { EmailModule } from '../email/email.module.js';
import { InboxModule } from '../inbox/inbox.module.js';
import { HomeContentController } from './home-content.controller.js';
import { MediaController } from './media.controller.js';
import { BlogController } from './blog.controller.js';
import { BlogService } from './blog.service.js';
import { FaqsController } from './faqs.controller.js';
import { FaqsService } from './faqs.service.js';
import { MessagesController } from './messages.controller.js';
import { PagesController } from './pages.controller.js';
import { PagesService } from './pages.service.js';
import { MessagesService } from './messages.service.js';
import { ContentMediaUsage } from './content-media-usage.js';

/** Content managed in the admin: contact messages, FAQs, pages, blog posts and comments, home banners, featured collection, footer. */
@Module({
  imports: [
    AuthModule,
    CatalogModule,
    UploadsModule,
    SettingsModule,
    EmailModule,
    InboxModule,
    PushModule,
  ],
  controllers: [
    MessagesController,
    FaqsController,
    PagesController,
    BlogController,
    HomeContentController,
    MediaController,
  ],
  providers: [ContentMediaUsage, MessagesService, FaqsService, PagesService, BlogService],
  exports: [MessagesService, BlogService],
})
export class ContentModule {}
