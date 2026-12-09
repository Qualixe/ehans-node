import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  AdminUser,
  ContactMessageInput,
  EmailSettingsInput,
  EmailSettingsView,
} from '@ehans/shared';
import type { Env } from '../../config/env.schema.js';
import { SettingsService } from '../settings/settings.service.js';
import { isPlainAddress, type Mail, sendMail, SmtpError } from './smtp-client.js';

/** Saved in app_settings key `email`; the password never leaves the server. */
interface StoredEmail extends Omit<EmailSettingsInput, 'password'> {
  password: string | null;
}

const DEFAULTS: StoredEmail = {
  host: '',
  port: 465,
  security: 'ssl',
  username: '',
  password: null,
  fromEmail: '',
  fromName: '',
  recipients: [],
  contactMessages: true,
};

const complete = (s: StoredEmail) =>
  !!s.host && !!s.username && !!s.password && !!s.fromEmail && s.recipients.length > 0;

/** "9 Dec 2026, 4:05 pm" in Dhaka time. */
const dhakaTime = (d: Date) =>
  d.toLocaleString('en-GB', {
    timeZone: 'Asia/Dhaka',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

/**
 * Settings → Email: the store's own mailbox (SMTP) sends notification emails to the team.
 * For now: every new contact page message. Sending never blocks or fails what triggered it.
 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private last: EmailSettingsView['last'] = null;

  constructor(
    private readonly settings: SettingsService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  private stored(): Promise<StoredEmail> {
    return this.settings.get<StoredEmail>('email', DEFAULTS);
  }

  private toView(s: StoredEmail): EmailSettingsView {
    const { password, ...rest } = s;
    return {
      ...rest,
      passwordHint: password ? `••••${password.slice(-4)}` : null,
      complete: complete(s),
      last: this.last,
    };
  }

  async view(): Promise<EmailSettingsView> {
    return this.toView(await this.stored());
  }

  async save(input: EmailSettingsInput, actor: AdminUser): Promise<EmailSettingsView> {
    const current = await this.stored();
    const recipients = [...new Set(input.recipients.map((r) => r.trim().toLowerCase()))].filter(
      Boolean,
    );
    const username = input.username.trim();
    // "Send from" left empty = the mailbox itself (when the username is an address)
    const fromEmail = input.fromEmail.trim() || (isPlainAddress(username) ? username : '');
    const next: StoredEmail = {
      host: input.host.trim().toLowerCase(),
      port: input.port,
      security: input.security,
      username,
      password: input.password ? input.password : current.password,
      fromEmail: fromEmail.toLowerCase(),
      fromName: input.fromName.trim(),
      recipients,
      contactMessages: input.contactMessages,
    };
    await this.settings.set('email', next);
    this.last = null; // a result from the old settings would mislead
    this.logger.log('email settings saved', { staffId: actor.id, host: next.host });
    return this.toView(next);
  }

  /** Forget the saved password (emails stop until a new one is saved). */
  async removePassword(actor: AdminUser): Promise<EmailSettingsView> {
    const next = { ...(await this.stored()), password: null };
    await this.settings.set('email', next);
    this.last = null;
    this.logger.log('email password removed', { staffId: actor.id });
    return this.toView(next);
  }

  /** Sends a test email to the recipients with the saved settings; throws what went wrong. */
  async test(actor: AdminUser): Promise<EmailSettingsView> {
    const s = await this.stored();
    if (!complete(s)) {
      throw new BadRequestException(
        'Fill in the server, username, password, sender and at least one recipient, then save.',
      );
    }
    const store = await this.settings.store();
    try {
      await this.deliver(s, {
        subject: `Test email from ${store.name}`,
        text: [
          `This is a test email from ${store.name}.`,
          '',
          'Email sending works: new contact page messages will arrive at this address.',
          '',
          `Sent by ${actor.name} on ${dhakaTime(new Date())} (Dhaka time).`,
        ].join('\n'),
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof SmtpError ? error.message : 'The email could not be sent.',
      );
    }
    this.logger.log('test email sent', { staffId: actor.id });
    return this.toView(s);
  }

  /** A new contact page message → the team's inbox (reply goes to the visitor when they gave an email). */
  async contactMessage(message: ContactMessageInput, receivedAt = new Date()): Promise<void> {
    try {
      const s = await this.stored();
      if (!s.contactMessages || !complete(s)) return;
      const store = await this.settings.store();
      const admin = this.config.get('CORS_ORIGINS', { infer: true })[0];
      await this.deliver(s, {
        subject: `New message from ${message.name}: ${message.subject}`,
        replyTo: message.email,
        text: [
          `New message from the contact page of ${store.name}.`,
          '',
          `Name:     ${message.name}`,
          `Phone:    ${message.phone}`,
          `Email:    ${message.email ?? 'not given'}`,
          `Subject:  ${message.subject}`,
          `Received: ${dhakaTime(receivedAt)} (Dhaka time)`,
          '',
          'Message:',
          message.message,
          '',
          '---',
          message.email
            ? 'Reply to this email to answer them, or call / WhatsApp the number above.'
            : 'Call or WhatsApp the number above to answer them.',
          ...(admin ? [`All messages: ${admin}/admin/messages`] : []),
        ].join('\n'),
      });
      this.logger.log('contact message emailed', { recipients: s.recipients.length });
    } catch (error) {
      this.logger.warn('contact message email failed', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private async deliver(
    s: StoredEmail,
    mail: Pick<Mail, 'subject' | 'text' | 'replyTo'>,
  ): Promise<void> {
    const store = await this.settings.store();
    try {
      await sendMail(
        {
          host: s.host,
          port: s.port,
          security: s.security,
          username: s.username,
          password: s.password ?? '',
        },
        {
          ...mail,
          from: { email: s.fromEmail, name: s.fromName || store.name },
          to: s.recipients,
        },
      );
      this.last = { ok: true, at: new Date().toISOString(), error: null };
    } catch (error) {
      const text = error instanceof SmtpError ? error.message : 'The email could not be sent.';
      this.last = { ok: false, at: new Date().toISOString(), error: text };
      throw error;
    }
  }
}
