import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { FaqsController } from './faqs.controller.js';
import { FaqsService } from './faqs.service.js';
import { MessagesController } from './messages.controller.js';
import { PagesController } from './pages.controller.js';
import { PagesService } from './pages.service.js';
import { MessagesService } from './messages.service.js';

/** Content managed in the admin: contact messages, FAQs, pages (blog and banners come next). */
@Module({
  imports: [AuthModule],
  controllers: [MessagesController, FaqsController, PagesController],
  providers: [MessagesService, FaqsService, PagesService],
  exports: [MessagesService],
})
export class ContentModule {}
