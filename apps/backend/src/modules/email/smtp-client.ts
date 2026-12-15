import { randomUUID } from 'node:crypto';
import net from 'node:net';
import tls from 'node:tls';
import type { EmailSecurity } from '@ehans/shared';

/**
 * A small SMTP client on Node's own net/tls (no mail library): connect over SSL/TLS (465) or
 * STARTTLS (587), sign in (AUTH PLAIN, else LOGIN), send one plain-text UTF-8 message.
 * Credentials only ever travel encrypted; certificates are verified.
 */

export interface SmtpConfig {
  host: string;
  port: number;
  security: EmailSecurity;
  username: string;
  password: string;
}

export interface Mail {
  from: { email: string; name: string };
  to: string[];
  replyTo?: string | null;
  subject: string;
  text: string;
  /** optional HTML version; sent as multipart/alternative with `text` for clients without HTML */
  html?: string;
}

/** A failure worth showing to staff (no secrets in the message). */
export class SmtpError extends Error {}

interface Reply {
  code: number;
  text: string;
}

const IDLE_TIMEOUT_MS = 20_000;

/** One plain address: no spaces, brackets, quotes or line breaks (they could inject headers). */
export const PLAIN_ADDRESS = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]+$/;
export const isPlainAddress = (value: string) => PLAIN_ADDRESS.test(value) && value.length <= 254;

/** RFC 2047 encoded words (UTF-8, base64), split so no word passes 75 characters. */
export function encodeHeader(value: string): string {
  const clean = value.replace(/[\r\n]+/g, ' ').trim();
  if (/^[\x20-\x7e]*$/.test(clean) && !/=\?/.test(clean)) return clean;
  const words: string[] = [];
  let chunk = '';
  for (const ch of clean) {
    if (Buffer.byteLength(chunk + ch) > 45) {
      words.push(chunk);
      chunk = '';
    }
    chunk += ch;
  }
  if (chunk) words.push(chunk);
  return words.map((w) => `=?UTF-8?B?${Buffer.from(w).toString('base64')}?=`).join('\r\n ');
}

/** A display name for From: quoted when plain ASCII, encoded otherwise. */
const displayName = (name: string) => {
  const clean = name.replace(/[\r\n"\\]+/g, ' ').trim();
  if (!clean) return '';
  return /^[\x20-\x7e]*$/.test(clean) ? `"${clean}"` : encodeHeader(clean);
};

/** UTF-8 text as base64 in 76-character lines (CRLF line endings first). */
const base64Lines = (value: string) =>
  Buffer.from(value.replace(/\r?\n/g, '\r\n')).toString('base64').replace(/.{76}/g, '$&\r\n');

/** The whole message (headers + base64 body / text + HTML parts), CRLF line endings. */
export function buildMessage(mail: Mail, now = new Date()): string {
  const domain = mail.from.email.split('@')[1] ?? 'localhost';
  const name = displayName(mail.from.name);
  const boundary = `=_ehans_${randomUUID().replace(/-/g, '')}`;
  const part = (type: string, value: string) =>
    [
      `--${boundary}`,
      `Content-Type: ${type}; charset=UTF-8`,
      'Content-Transfer-Encoding: base64',
      '',
      base64Lines(value),
    ].join('\r\n');
  const body = mail.html
    ? [part('text/plain', mail.text), part('text/html', mail.html), `--${boundary}--`].join('\r\n')
    : base64Lines(mail.text);
  const headers = [
    `From: ${name ? `${name} ` : ''}<${mail.from.email}>`,
    `To: ${mail.to.join(', ')}`,
    ...(mail.replyTo ? [`Reply-To: ${mail.replyTo}`] : []),
    `Subject: ${encodeHeader(mail.subject)}`,
    `Date: ${now.toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${randomUUID()}@${domain}>`,
    'MIME-Version: 1.0',
    ...(mail.html
      ? [`Content-Type: multipart/alternative; boundary="${boundary}"`]
      : ['Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64']),
  ];
  return `${headers.join('\r\n')}\r\n\r\n${body}`;
}

/** Reads SMTP replies (multi-line ones joined) from the current socket. */
class Session {
  private buffer = '';
  private lines: string[] = [];
  private readonly ready: Reply[] = [];
  private waiter: { resolve: (r: Reply) => void; reject: (e: Error) => void } | null = null;
  private failure: Error | null = null;

  constructor(public socket: net.Socket) {
    this.listen(socket);
  }

  private listen(socket: net.Socket) {
    socket.on('data', (d: Buffer) => this.onData(d.toString('utf8')));
    socket.on('error', (e) => this.fail(new SmtpError(connectionError(e))));
    socket.on('close', () => this.fail(new SmtpError('The mail server closed the connection.')));
    socket.setTimeout(IDLE_TIMEOUT_MS, () => {
      this.fail(new SmtpError('The mail server did not answer in time.'));
      socket.destroy();
    });
  }

  /** STARTTLS: from now on everything goes through the encrypted socket. */
  upgrade(host: string): void {
    const plain = this.socket;
    plain.removeAllListeners('data');
    plain.removeAllListeners('close');
    plain.removeAllListeners('error');
    plain.setTimeout(0);
    plain.on('error', () => undefined); // reported through the TLS socket
    this.socket = tls.connect({ socket: plain, servername: host });
    this.listen(this.socket);
  }

  private onData(chunk: string) {
    this.buffer += chunk;
    let i: number;
    while ((i = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, i).replace(/\r$/, '');
      this.buffer = this.buffer.slice(i + 1);
      this.lines.push(line);
      if (/^\d{3}(?: |$)/.test(line)) {
        const reply = {
          code: Number(line.slice(0, 3)),
          text: this.lines.map((l) => l.slice(4)).join('\n'),
        };
        this.lines = [];
        if (this.waiter) {
          const w = this.waiter;
          this.waiter = null;
          w.resolve(reply);
        } else this.ready.push(reply);
      }
    }
  }

  private fail(error: Error) {
    if (this.failure) return;
    this.failure = error;
    if (this.waiter) {
      const w = this.waiter;
      this.waiter = null;
      w.reject(error);
    }
  }

  read(): Promise<Reply> {
    const next = this.ready.shift();
    if (next) return Promise.resolve(next);
    if (this.failure) return Promise.reject(this.failure);
    return new Promise((resolve, reject) => (this.waiter = { resolve, reject }));
  }

  async expect(codes: number[], step: string): Promise<Reply> {
    const reply = await this.read();
    if (!codes.includes(reply.code)) {
      const text = reply.text.replace(/\s+/g, ' ').slice(0, 200);
      throw new SmtpError(`${step}: the mail server answered ${reply.code} ${text}`.trim());
    }
    return reply;
  }

  async command(line: string, codes: number[], step: string): Promise<Reply> {
    this.socket.write(`${line}\r\n`);
    return this.expect(codes, step);
  }
}

function connectionError(e: Error & { code?: string }): string {
  switch (e.code) {
    case 'ENOTFOUND':
    case 'EAI_AGAIN':
      return 'The mail server name was not found. Check the SMTP host.';
    case 'ECONNREFUSED':
      return 'The mail server refused the connection. Check the host and port.';
    case 'ETIMEDOUT':
      return 'The mail server did not answer. Check the host and port.';
    case 'ERR_TLS_CERT_ALTNAME_INVALID':
    case 'DEPTH_ZERO_SELF_SIGNED_CERT':
    case 'SELF_SIGNED_CERT_IN_CHAIN':
    case 'UNABLE_TO_VERIFY_LEAF_SIGNATURE':
    case 'CERT_HAS_EXPIRED':
      return "The mail server's security certificate is not valid for this host name.";
    default:
      return /wrong version number|ssl3_get_record|packet length/i.test(e.message)
        ? 'Encryption did not start: try the other security option (SSL/TLS on 465, STARTTLS on 587).'
        : 'Could not talk to the mail server.';
  }
}

export interface SendOptions {
  now?: Date;
  /** tests only: hand back an already-connected socket instead of opening SSL/TLS or TCP */
  connect?: (config: SmtpConfig) => net.Socket;
}

/** Sends one message; resolves when the server accepted it, else throws SmtpError. */
export async function sendMail(
  config: SmtpConfig,
  mail: Mail,
  { now = new Date(), connect }: SendOptions = {},
): Promise<void> {
  for (const address of [mail.from.email, ...mail.to, ...(mail.replyTo ? [mail.replyTo] : [])]) {
    if (!isPlainAddress(address)) throw new SmtpError(`"${address}" is not a valid email address.`);
  }
  const socket = connect
    ? connect(config)
    : config.security === 'ssl'
      ? tls.connect({ host: config.host, port: config.port, servername: config.host })
      : net.connect({ host: config.host, port: config.port });
  const session = new Session(socket);
  const helloName = (mail.from.email.split('@')[1] ?? 'localhost').replace(/[^a-z0-9.-]/gi, '');
  try {
    await session.expect([220], 'Connecting');
    let hello = await session.command(`EHLO ${helloName}`, [250], 'Greeting');
    if (config.security === 'starttls') {
      if (!/^STARTTLS\b/im.test(hello.text)) {
        throw new SmtpError(
          'This mail server does not offer STARTTLS on this port. Choose SSL/TLS (port 465).',
        );
      }
      await session.command('STARTTLS', [220], 'Starting encryption');
      session.upgrade(config.host);
      hello = await session.command(`EHLO ${helloName}`, [250], 'Greeting');
    }
    const auth = /^AUTH[ =](.*)$/im.exec(hello.text)?.[1]?.toUpperCase() ?? '';
    const b64 = (s: string) => Buffer.from(s, 'utf8').toString('base64');
    try {
      if (/\bPLAIN\b/.test(auth) || !/\bLOGIN\b/.test(auth)) {
        await session.command(
          `AUTH PLAIN ${b64(`\0${config.username}\0${config.password}`)}`,
          [235],
          'Signing in',
        );
      } else {
        await session.command('AUTH LOGIN', [334], 'Signing in');
        await session.command(b64(config.username), [334], 'Signing in');
        await session.command(b64(config.password), [235], 'Signing in');
      }
    } catch (error) {
      if (
        error instanceof SmtpError &&
        error.message.startsWith('Signing in: the mail server answered 5')
      ) {
        throw new SmtpError(
          'The mail server refused the username or password. For Gmail, use an app password.',
        );
      }
      throw error;
    }
    await session.command(`MAIL FROM:<${mail.from.email}>`, [250], 'Sender');
    for (const to of mail.to)
      await session.command(`RCPT TO:<${to}>`, [250, 251], `Recipient ${to}`);
    await session.command('DATA', [354], 'Sending');
    await session.command(`${buildMessage(mail, now)}\r\n.`, [250], 'Sending');
    session.socket.write('QUIT\r\n');
  } finally {
    session.socket.end();
    setTimeout(() => session.socket.destroy(), 1_000).unref();
  }
}
