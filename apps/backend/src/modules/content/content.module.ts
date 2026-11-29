import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { FaqsController } from './faqs.controller.js';
import { FaqsService } from './faqs.service.js';
import { MessagesController } from './messages.controller.js';
import { MessagesService } from './messages.service.js';

/** Content managed in the admin: contact messages, FAQs (pages, blog and banners come next). */
@Module({
  imports: [AuthModule],
  controllers: [MessagesController, FaqsController],
  providers: [MessagesService, FaqsService],
  exports: [MessagesService],
})
export class ContentModule {}
