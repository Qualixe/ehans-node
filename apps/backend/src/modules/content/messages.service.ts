import { HttpException, HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type {
  AdminContactMessage,
  AdminNotification,
  AdminUser,
  ContactMessageInput,
  ContactSubject,
  MessageFilter,
  MessagesPage,
} from '@ehans/shared';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { LoginThrottle } from '../auth/login-throttle.js';
import { EmailService } from '../email/email.service.js';
import { InboxService } from '../inbox/inbox.service.js';

const PAGE_SIZE = 20;

type Row = Prisma.ContactMessageGetPayload<object>;
const toAdmin = (r: Row): AdminContactMessage => ({
  id: r.id,
  name: r.name,
  phone: r.phone,
  email: r.email,
  subject: r.subject as ContactSubject,
  message: r.message,
  read: r.readAt !== null,
  archived: r.archived,
  createdAt: r.createdAt.toISOString(),
});

/**
 * The storefront contact form: since the Inbox has a "Contact form" channel, new messages go
 * there (InboxService.receiveWebsite). The old Content → Messages list (contact_messages) is kept
 * read-only for history; the migration copied it into the Inbox.
 * Exported for the dashboard's unread badge.
 */
@Injectable()
export class MessagesService {
  private readonly logger = new Logger(MessagesService.name);
  /** 5 messages per 10 minutes from one network (stops form spam without bothering people). */
  private readonly throttle = new LoginThrottle(5, 10 * 60_000);

  constructor(
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
    private readonly inbox: InboxService,
  ) {}

  async receive(input: ContactMessageInput, ip: string | undefined): Promise<void> {
    const key = ip ?? 'unknown';
    const wait = this.throttle.retryAfter(key);
    if (wait > 0) {
      throw new HttpException(
        `Too many messages from your network. Please try again in ${Math.ceil(wait / 60)} minutes or call us.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    this.throttle.hit(key);
    // the admin Inbox ("Contact form" channel), one conversation per phone number
    const at = new Date();
    await this.inbox.receiveWebsite({
      name: input.name,
      phone: input.phone,
      email: input.email ?? null,
      subject: input.subject,
      message: input.message,
      at,
    });
    this.logger.log('contact message received');
    // Settings → Email: a copy to the team's mailbox, in the background (never fails the form)
    void this.email.contactMessage(input, at);
  }

  async list(filter: MessageFilter, q: string | undefined, page: number): Promise<MessagesPage> {
    const search = q?.trim();
    const where: Prisma.ContactMessageWhereInput = {
      archived: filter === 'archived',
      ...(filter === 'unread' ? { readAt: null } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { phone: { contains: search } },
              { email: { contains: search, mode: 'insensitive' } },
              { message: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [total, rows, inbox, unread, archived] = await Promise.all([
      this.prisma.contactMessage.count({ where }),
      this.prisma.contactMessage.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      this.prisma.contactMessage.count({ where: { archived: false } }),
      this.prisma.contactMessage.count({ where: { archived: false, readAt: null } }),
      this.prisma.contactMessage.count({ where: { archived: true } }),
    ]);
    return {
      items: rows.map(toAdmin),
      page,
      pageSize: PAGE_SIZE,
      total,
      totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
      counts: { inbox, unread, archived },
    };
  }

  async update(
    id: string,
    change: { read?: boolean; archived?: boolean },
    admin: AdminUser,
  ): Promise<void> {
    await this.prisma.contactMessage
      .update({
        where: { id },
        data: {
          ...(change.read === undefined ? {} : { readAt: change.read ? new Date() : null }),
          // archiving also marks it read: it is dealt with
          ...(change.archived === undefined
            ? {}
            : { archived: change.archived, ...(change.archived ? { readAt: new Date() } : {}) }),
        },
      })
      .catch(notFound);
    this.logger.log('contact message updated', { messageId: id, staffId: admin.id, ...change });
  }

  async remove(id: string, admin: AdminUser): Promise<void> {
    await this.prisma.contactMessage.delete({ where: { id } }).catch(notFound);
    this.logger.log('contact message deleted', { messageId: id, staffId: admin.id });
  }

  /** Sidebar badge. */
  /** Bell feed: unread contact messages, newest first. */
  async unreadNotifications(limit = 10): Promise<AdminNotification[]> {
    const rows = await this.prisma.contactMessage.findMany({
      where: { archived: false, readAt: null },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: { id: true, name: true, subject: true, message: true, createdAt: true },
    });
    return rows.map((m) => ({
      id: `message:${m.id}`,
      kind: 'message',
      title: `Message from ${m.name}`,
      text: `${m.subject}: ${m.message}`.slice(0, 120),
      href: '/admin/messages',
      at: m.createdAt.toISOString(),
    }));
  }

  unreadCount(): Promise<number> {
    return this.prisma.contactMessage.count({ where: { archived: false, readAt: null } });
  }
}

function notFound(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
    throw new NotFoundException('Message not found');
  }
  throw error;
}
