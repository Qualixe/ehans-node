import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import { request } from 'node:https';
import { isIP } from 'node:net';
import { BadRequestException } from '@nestjs/common';

/**
 * Downloads a picture from a public https address (a picture pasted into the blog editor from
 * Google Docs or another site) so it can be stored with our own uploads.
 *
 * Safety (the server makes the request, so it must not reach anything private):
 * - https only, standard port, no user:password in the address;
 * - every address the name resolves to is checked when the connection is made (so a name
 *   can't resolve to a public address first and a private one later), and again on each
 *   redirect (at most 3);
 * - the body is cut off past `maxBytes`, the whole fetch past 15 seconds.
 * What comes back is checked as an image by UploadsService.storeImage (magic bytes).
 */
export async function fetchRemoteImage(address: string, maxBytes: number): Promise<Buffer> {
  let url = parse(address);
  for (let hop = 0; hop <= 3; hop++) {
    const res = await get(url, maxBytes);
    if ('redirect' in res) {
      url = parse(new URL(res.redirect, url).toString());
      continue;
    }
    return res.body;
  }
  throw new BadRequestException('That picture link redirects too many times.');
}

function parse(address: string): URL {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    throw new BadRequestException('That is not a picture link.');
  }
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443'))
    throw new BadRequestException('Only https picture links can be copied.');
  if (isIP(url.hostname.replace(/^\[|\]$/g, '')) && isPrivate(url.hostname.replace(/^\[|\]$/g, '')))
    throw new BadRequestException('That picture link is not public.');
  return url;
}

/** Private, loopback, link-local, carrier-grade NAT, multicast and reserved addresses. */
export function isPrivate(ip: string): boolean {
  const v4 = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
  if (isIP(v4) === 4) {
    const [a = 0, b = 0] = v4.split('.').map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  const x = ip.toLowerCase();
  return (
    x === '::' ||
    x === '::1' ||
    x.startsWith('fc') ||
    x.startsWith('fd') ||
    x.startsWith('fe8') ||
    x.startsWith('fe9') ||
    x.startsWith('fea') ||
    x.startsWith('feb') ||
    x.startsWith('ff') ||
    x.startsWith('64:ff9b') ||
    x.startsWith('2001:db8')
  );
}

type LookupCallback = (
  err: NodeJS.ErrnoException | null,
  address: string | LookupAddress[],
  family?: number,
) => void;

/** dns.lookup that refuses private addresses (used by the socket, so it's what we connect to). */
function safeLookup(hostname: string, options: object, callback: LookupCallback) {
  dnsLookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, []);
    const list = addresses as LookupAddress[];
    if (!list.length || list.some((a) => isPrivate(a.address)))
      return callback(Object.assign(new Error('private address'), { code: 'EPRIVATE' }), []);
    const wantsAll = (options as { all?: boolean }).all;
    if (wantsAll) return callback(null, list);
    callback(null, list[0]!.address, list[0]!.family);
  });
}

function get(url: URL, maxBytes: number): Promise<{ body: Buffer } | { redirect: string }> {
  return new Promise((resolve, reject) => {
    const fail = (message: string) => reject(new BadRequestException(message));
    const req = request(
      url,
      {
        method: 'GET',
        lookup: safeLookup as never,
        timeout: 15_000,
        headers: { 'user-agent': 'Mozilla/5.0 (picture copy)', accept: 'image/*' },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          return resolve({ redirect: res.headers.location });
        }
        if (status !== 200) {
          res.resume();
          return fail('That picture could not be copied (the site refused it).');
        }
        const length = Number(res.headers['content-length'] ?? 0);
        if (length > maxBytes) {
          res.destroy();
          return fail('That picture is too big to copy.');
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > maxBytes) {
            res.destroy();
            fail('That picture is too big to copy.');
            return;
          }
          chunks.push(chunk);
        });
        res.on('end', () => resolve({ body: Buffer.concat(chunks) }));
        res.on('error', () => fail('That picture could not be copied.'));
      },
    );
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', (e: NodeJS.ErrnoException) =>
      fail(
        e.code === 'EPRIVATE'
          ? 'That picture link is not public.'
          : 'That picture could not be copied.',
      ),
    );
    req.end();
  });
}
