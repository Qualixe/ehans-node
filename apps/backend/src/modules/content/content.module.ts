import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CatalogModule } from '../catalog/catalog.module.js';
import { UploadsModule } from '../uploads/uploads.module.js';
import { BlogController } from './blog.controller.js';
import { BlogService } from './blog.service.js';
import { FaqsController } from './faqs.controller.js';
import { FaqsService } from './faqs.service.js';
import { MessagesController } from './messages.controller.js';
import { PagesController } from './pages.controller.js';
import { PagesService } from './pages.service.js';
import { MessagesService } from './messages.service.js';

/** Content managed in the admin: contact messages, FAQs, pages, blog posts and comments (home banners come next). */
@Module({
  imports: [AuthModule, CatalogModule, UploadsModule],
  controllers: [MessagesController, FaqsController, PagesController, BlogController],
  providers: [MessagesService, FaqsService, PagesService, BlogService],
  exports: [MessagesService, BlogService],
})
export class ContentModule {}
