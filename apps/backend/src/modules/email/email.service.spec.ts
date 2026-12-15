import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminUser } from '@ehans/shared';

/** sendMail stand-in: records calls, then runs `behaviour` (a plain function, not vi.fn). */
const calls: unknown[][] = [];
let behaviour: () => Promise<void> = async () => undefined;
vi.mock('./smtp-client.js', async (original) => ({
  ...(await original<typeof import('./smtp-client.js')>()),
  sendMail: (...args: unknown[]) => {
    calls.push(args);
    return behaviour();
  },
}));

const { EmailService } = await import('./email.service.js');
const { SmtpError } = await import('./smtp-client.js');

const admin = { id: 'a1', name: 'Owner' } as AdminUser;
const message = {
  name: 'Rahim',
  phone: '01711111111',
  email: 'rahim@example.com',
  subject: 'Order help' as const,
  message: 'Where is my parcel?',
};

function setup(saved: object = {}) {
  let stored: object = saved;
  const settings = {
    get: vi.fn(async (_key: string, defaults: object) => ({ ...defaults, ...stored })),
    set: vi.fn(async (_key: string, value: object) => (stored = value)),
    store: vi.fn(async () => ({ name: 'Ehans Mart' })),
  };
  const config = { get: vi.fn(() => ['https://shop.example.com']) };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const staff = { setInviteMailer: vi.fn() };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return {
    service: new EmailService(settings as any, config as any, staff as any),
    settings,
    staff,
  };
}

const ready = {
  host: 'smtp.example.com',
  port: 465,
  security: 'ssl',
  username: 'shop@example.com',
  password: 'super-secret-1234',
  fromEmail: 'shop@example.com',
  fromName: '',
  recipients: ['owner@example.com'],
  contactMessages: true,
};

beforeEach(() => {
  calls.length = 0;
  behaviour = async () => undefined;
});

describe('EmailService', () => {
  it('never returns the password, only its last 4 characters', async () => {
    const view = await setup(ready).service.view();
    expect(view.passwordHint).toBe('••••1234');
    expect(JSON.stringify(view)).not.toContain('super-secret');
    expect(view.complete).toBe(true);
  });

  it('keeps the saved password when the form sends none', async () => {
    const { service, settings } = setup(ready);
    await service.save(
      { ...ready, security: 'ssl', password: '', recipients: ['A@Example.com '] },
      admin,
    );
    expect(settings.set).toHaveBeenCalledWith(
      'email',
      expect.objectContaining({ password: 'super-secret-1234', recipients: ['a@example.com'] }),
    );
  });

  it('sends from the mailbox itself when no sender address is given', async () => {
    const { service } = setup({});
    const view = await service.save({ ...ready, fromEmail: '', security: 'ssl' }, admin);
    expect(view.fromEmail).toBe('shop@example.com');
    expect(view.complete).toBe(true);
  });

  it('emails a contact message with the visitor as reply-to', async () => {
    await setup(ready).service.contactMessage(message, new Date('2026-12-09T10:05:00Z'));
    expect(calls).toHaveLength(1);
    const [, mail] = calls[0] as [
      unknown,
      { replyTo: string; to: string[]; subject: string; text: string; from: { name: string } },
    ];
    expect(mail.replyTo).toBe('rahim@example.com');
    expect(mail.to).toEqual(['owner@example.com']);
    expect(mail.from.name).toBe('Ehans Mart');
    expect(mail.subject).toBe('New message from Rahim: Order help');
    expect(mail.text).toContain('Where is my parcel?');
    expect(mail.text).toContain('01711111111');
    expect(mail.text).toContain('9 Dec 2026, 4:05 pm');
    expect(mail.text).toContain('https://shop.example.com/admin/messages');
  });

  it('sends nothing until it is set up, or when contact emails are off', async () => {
    await setup({}).service.contactMessage(message);
    await setup({ ...ready, contactMessages: false }).service.contactMessage(message);
    expect(calls).toHaveLength(0);
  });

  it('never throws when sending fails, and remembers the error', async () => {
    behaviour = async () => {
      throw new SmtpError('The mail server refused the username or password.');
    };
    const { service } = setup(ready);
    await expect(service.contactMessage(message)).resolves.toBeUndefined();
    expect((await service.view()).last).toMatchObject({
      ok: false,
      error: 'The mail server refused the username or password.',
    });
  });

  it('reports a failed test email to the admin', async () => {
    behaviour = async () => {
      throw new SmtpError('The mail server name was not found. Check the SMTP host.');
    };
    await expect(setup(ready).service.test(admin)).rejects.toThrow(/name was not found/);
  });

  describe('staff invite', () => {
    const invite = {
      to: 'new@example.com',
      name: 'Karim',
      link: 'https://shop.example.com/admin/invite/abc',
      invitedBy: 'Owner',
      expiresAt: new Date('2026-12-17T10:00:00Z'),
    };

    it('registers itself as the staff invite sender', () => {
      const { service, staff } = setup(ready);
      service.onModuleInit();
      expect(staff.setInviteMailer).toHaveBeenCalledOnce();
    });

    it('emails only the new member, with the link', async () => {
      await setup(ready).service.staffInvite(invite);
      const [, mail] = calls[0] as [unknown, { to: string[]; subject: string; text: string }];
      expect(mail.to).toEqual(['new@example.com']);
      expect(mail.subject).toBe("You're invited to the Ehans Mart admin");
      expect(mail.text).toContain(invite.link);
      expect(mail.text).toContain('Owner added you');
    });

    it('works without team recipients, refuses without a mailbox', async () => {
      await setup({ ...ready, recipients: [] }).service.staffInvite(invite);
      expect(calls).toHaveLength(1);
      await expect(setup({}).service.staffInvite(invite)).rejects.toThrow(/not set up/);
    });
  });
});
