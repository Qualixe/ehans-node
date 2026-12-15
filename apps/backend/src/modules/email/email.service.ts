import { BadRequestException, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  AdminUser,
  ContactMessageInput,
  EmailSettingsInput,
  EmailSettingsView,
} from '@ehans/shared';
import type { Env } from '../../config/env.schema.js';
import { StaffService } from '../auth/staff.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { type EmailContent, emailLogo, renderEmail } from './email-layout.js';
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

/** Enough to send anything (the team recipients are only needed for team notifications). */
const canSend = (s: StoredEmail) => !!s.host && !!s.username && !!s.password && !!s.fromEmail;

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
export class EmailService implements OnModuleInit {
  private readonly logger = new Logger(EmailService.name);
  private last: EmailSettingsView['last'] = null;

  constructor(
    private readonly settings: SettingsService,
    private readonly config: ConfigService<Env, true>,
    private readonly staff: StaffService,
  ) {}

  onModuleInit(): void {
    // the auth module can't depend on this one (settings → auth), so it is handed the sender
    this.staff.setInviteMailer((mail) => this.staffInvite(mail));
  }

  /** Settings → Staff: "set your password" link to a new staff member. Throws when it can't send. */
  async staffInvite(mail: {
    to: string;
    name: string;
    link: string;
    invitedBy: string;
    expiresAt: Date;
  }): Promise<void> {
    const s = await this.stored();
    if (!canSend(s)) {
      throw new Error('Settings → Email is not set up, so the invite was not emailed.');
    }
    const store = await this.settings.store();
    await this.deliver(
      s,
      {
        subject: `You're invited to the ${store.name} admin`,
        text: [
          `Hi ${mail.name},`,
          '',
          `${mail.invitedBy} added you to the ${store.name} admin.`,
          '',
          'Set your password to get started:',
          mail.link,
          '',
          `The link works once, until ${dhakaTime(mail.expiresAt)} (Dhaka time).`,
          `After that, sign in at ${new URL(mail.link).origin}/admin with ${mail.to} and your password.`,
          '',
          "If you weren't expecting this, you can ignore this email.",
        ].join('\n'),
        html: await this.branded({
          preheader: `${mail.invitedBy} added you to the ${store.name} admin. Set your password to start.`,
          heading: `Welcome to the team, ${mail.name.split(' ')[0]}!`,
          paragraphs: [
            `${mail.invitedBy} added you to the ${store.name} admin, where orders, products and customers are managed.`,
            'Set your password to get started:',
          ],
          button: { label: 'Set your password', url: mail.link },
          notes: [
            `This link works once, until ${dhakaTime(mail.expiresAt)} (Dhaka time).`,
            `After that, sign in at ${new URL(mail.link).origin}/admin with ${mail.to} and your password.`,
            "If you weren't expecting this, you can ignore this email.",
          ],
        }),
      },
      [mail.to],
    );
    this.logger.log('staff invite emailed');
  }

  /** The branded HTML version (logo, store colours) of an email. */
  private async branded(
    content: Omit<EmailContent, 'storeName' | 'logoUrl' | 'origin'>,
  ): Promise<string> {
    const store = await this.settings.store();
    const origin = this.config.get('CORS_ORIGINS', { infer: true })[0] ?? '';
    return renderEmail({
      ...content,
      storeName: store.name,
      logoUrl: emailLogo(store.logo, origin),
      origin,
    });
  }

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
        html: await this.branded({
          preheader: `Email sending works for ${store.name}.`,
          heading: 'Email sending works 🎉',
          paragraphs: [
            `This is a test email from ${store.name}.`,
            'New contact page messages and staff invites will now be emailed from this address.',
          ],
          notes: [`Sent by ${actor.name} on ${dhakaTime(new Date())} (Dhaka time).`],
        }),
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
        html: await this.branded({
          preheader: `${message.name}: ${message.message.slice(0, 90)}`,
          heading: `New message from ${message.name}`,
          paragraphs: [`Someone wrote to you from the contact page of ${store.name}.`],
          details: [
            ['Name', message.name],
            ['Phone', message.phone],
            ['Email', message.email ?? 'not given'],
            ['Subject', message.subject],
            ['Received', `${dhakaTime(receivedAt)} (Dhaka time)`],
          ],
          quote: message.message,
          ...(admin
            ? { button: { label: 'Open the inbox', url: `${admin}/admin/inbox/website` } }
            : {}),
          notes: [
            message.email
              ? 'Reply to this email to answer them, or call / WhatsApp the number above.'
              : 'Call or WhatsApp the number above to answer them.',
          ],
        }),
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
    mail: Pick<Mail, 'subject' | 'text' | 'replyTo' | 'html'>,
    to: string[] = s.recipients,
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
          to,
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
