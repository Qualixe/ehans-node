import net from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { buildMessage, encodeHeader, type Mail, sendMail, SmtpError } from './smtp-client.js';

/** A fake SMTP server: records every line it gets and answers like a real one. */
function fakeServer(
  opts: { auth?: 'PLAIN' | 'LOGIN'; password?: string; starttls?: boolean } = {},
) {
  const lines: string[] = [];
  let data = '';
  const server = net.createServer((socket) => {
    let buffer = '';
    let inData = false;
    let loginStep = 0;
    socket.write('220 fake.example.com ESMTP\r\n');
    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      let i: number;
      while ((i = buffer.indexOf('\r\n')) >= 0) {
        const line = buffer.slice(0, i);
        buffer = buffer.slice(i + 2);
        if (inData) {
          if (line === '.') {
            inData = false;
            socket.write('250 2.0.0 queued\r\n');
          } else data += `${line}\r\n`;
          continue;
        }
        lines.push(line);
        const b64 = (s: string) => Buffer.from(s).toString('base64');
        if (loginStep === 1) {
          loginStep = 2;
          socket.write('334 UGFzc3dvcmQ6\r\n');
        } else if (loginStep === 2) {
          loginStep = 0;
          socket.write(
            line === b64(opts.password ?? 'secret')
              ? '235 ok\r\n'
              : '535 5.7.8 authentication failed\r\n',
          );
        } else if (line.startsWith('EHLO')) {
          socket.write(
            `250-fake.example.com\r\n${opts.starttls ? '250-STARTTLS\r\n' : ''}250-AUTH ${opts.auth ?? 'PLAIN LOGIN'}\r\n250 8BITMIME\r\n`,
          );
        } else if (line.startsWith('AUTH PLAIN ')) {
          const [, user, pass] = Buffer.from(line.slice(11), 'base64').toString().split('\0');
          socket.write(
            user === 'shop@example.com' && pass === (opts.password ?? 'secret')
              ? '235 ok\r\n'
              : '535 5.7.8 authentication failed\r\n',
          );
        } else if (line === 'AUTH LOGIN') {
          loginStep = 1;
          socket.write('334 VXNlcm5hbWU6\r\n');
        } else if (line.startsWith('MAIL FROM') || line.startsWith('RCPT TO')) {
          socket.write('250 ok\r\n');
        } else if (line === 'DATA') {
          inData = true;
          socket.write('354 go ahead\r\n');
        } else if (line === 'QUIT') {
          socket.end('221 bye\r\n');
        } else socket.write('502 unknown\r\n');
      }
    });
  });
  return {
    lines,
    data: () => data,
    server,
    start: () =>
      new Promise<number>((resolve) =>
        server.listen(0, '127.0.0.1', () => resolve((server.address() as net.AddressInfo).port)),
      ),
  };
}

const mail: Mail = {
  from: { email: 'shop@example.com', name: 'এহান্স মার্ট' },
  to: ['owner@example.com', 'team@example.com'],
  replyTo: 'visitor@example.com',
  subject: 'New message from রহিম: Order help',
  text: 'Line one\nদ্বিতীয় লাইন\n.starts with a dot',
};

let close: (() => void) | null = null;
afterEach(() => close?.());

async function run(
  server: ReturnType<typeof fakeServer>,
  config: Partial<{ security: 'ssl' | 'starttls'; password: string }> = {},
) {
  const port = await server.start();
  close = () => server.server.close();
  return sendMail(
    {
      host: 'smtp.example.com',
      port,
      security: config.security ?? 'ssl',
      username: 'shop@example.com',
      password: config.password ?? 'secret',
    },
    mail,
    { connect: () => net.connect({ host: '127.0.0.1', port }) },
  );
}

describe('sendMail', () => {
  it('signs in with AUTH PLAIN and sends to every recipient', async () => {
    const server = fakeServer();
    await run(server);
    expect(server.lines[0]).toBe('EHLO example.com');
    expect(server.lines).toContain('MAIL FROM:<shop@example.com>');
    expect(server.lines).toContain('RCPT TO:<owner@example.com>');
    expect(server.lines).toContain('RCPT TO:<team@example.com>');
    const data = server.data();
    expect(data).toContain('Reply-To: visitor@example.com');
    expect(data).toContain('To: owner@example.com, team@example.com');
    expect(data).toContain('Content-Type: text/plain; charset=UTF-8');
    const body = data.split('\r\n\r\n')[1]!.replace(/\r\n/g, '');
    expect(Buffer.from(body, 'base64').toString('utf8')).toBe(
      'Line one\r\nদ্বিতীয় লাইন\r\n.starts with a dot',
    );
  });

  it('falls back to AUTH LOGIN when PLAIN is not offered', async () => {
    const server = fakeServer({ auth: 'LOGIN' });
    await run(server);
    expect(server.lines).toContain('AUTH LOGIN');
    expect(server.lines).toContain('DATA');
  });

  it('explains a refused password', async () => {
    const server = fakeServer();
    await expect(run(server, { password: 'wrong' })).rejects.toThrow(
      /refused the username or password/,
    );
    expect(server.lines).not.toContain('DATA');
  });

  it('never signs in unencrypted when STARTTLS is missing', async () => {
    const server = fakeServer({ starttls: false });
    await expect(run(server, { security: 'starttls' })).rejects.toThrow(/does not offer STARTTLS/);
    expect(server.lines.some((l) => l.startsWith('AUTH'))).toBe(false);
  });

  it('refuses an address that could inject headers before connecting', async () => {
    await expect(
      sendMail(
        { host: 'x.example.com', port: 1, security: 'ssl', username: 'u', password: 'p' },
        { ...mail, replyTo: 'a@example.com\r\nBcc: evil@example.com' },
        {
          connect: () => {
            throw new Error('must not connect');
          },
        },
      ),
    ).rejects.toBeInstanceOf(SmtpError);
  });
});

describe('message building', () => {
  it('encodes non-ASCII headers in short UTF-8 words', () => {
    const encoded = encodeHeader('নতুন বার্তা '.repeat(10));
    for (const word of encoded.split('\r\n ')) expect(word.length).toBeLessThanOrEqual(75);
    const decoded = encoded
      .split('\r\n ')
      .map((w) => Buffer.from(w.slice(10, -2), 'base64').toString('utf8'))
      .join('');
    expect(decoded).toBe('নতুন বার্তা '.repeat(10).trim());
  });

  it('sends text + HTML as multipart/alternative, each part UTF-8 base64', () => {
    const msg = buildMessage({
      from: { email: 'shop@example.com', name: 'Shop' },
      to: ['a@example.com'],
      subject: 'Hi',
      text: 'প্লেইন',
      html: '<p>এইচটিএমএল</p>',
    });
    const boundary = /boundary="([^"]+)"/.exec(msg)![1]!;
    expect(msg).toContain('Content-Type: multipart/alternative');
    const parts = msg.split(`--${boundary}`).slice(1, -1);
    expect(parts).toHaveLength(2);
    const decode = (p: string) =>
      Buffer.from(p.split('\r\n\r\n')[1]!.replace(/\r\n/g, ''), 'base64').toString('utf8');
    expect(parts[0]).toContain('text/plain');
    expect(decode(parts[0]!)).toBe('প্লেইন');
    expect(parts[1]).toContain('text/html');
    expect(decode(parts[1]!)).toBe('<p>এইচটিএমএল</p>');
    expect(msg.trimEnd().endsWith(`--${boundary}--`)).toBe(true);
    // no line may start with "." (SMTP would read it as the end of the message)
    expect(msg.split('\r\n').some((l) => l.startsWith('.'))).toBe(false);
  });

  it('keeps plain ASCII headers readable and strips line breaks', () => {
    expect(encodeHeader('Hello\r\nBcc: x@example.com')).toBe('Hello Bcc: x@example.com');
  });

  it('puts the sender name, date and a message id on the message', () => {
    const msg = buildMessage(
      { ...mail, from: { email: 'shop@example.com', name: 'Ehans Mart' } },
      new Date('2026-12-09T10:00:00Z'),
    );
    expect(msg).toContain('From: "Ehans Mart" <shop@example.com>');
    expect(msg).toContain('Date: Wed, 09 Dec 2026 10:00:00 +0000');
    expect(msg).toMatch(/Message-ID: <[0-9a-f-]+@example\.com>/);
  });
});
