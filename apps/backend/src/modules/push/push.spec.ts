import { createVerify, generateKeyPairSync } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { StaffService } from '../auth/staff.service.js';
import type { SettingsService } from '../settings/settings.service.js';
import { FcmClient, parseServiceAccount, signedJwt } from './fcm-client.js';
import { PushService } from './push.service.js';

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const keyFile = JSON.stringify({
  type: 'service_account',
  project_id: 'ehans-admin',
  client_email: 'push@ehans-admin.iam.gserviceaccount.com',
  private_key: pem,
});
const sa = parseServiceAccount(keyFile);

const json = (status: number, body: unknown) =>
  ({ ok: status < 300, status, json: async () => body }) as Response;

describe('parseServiceAccount', () => {
  it('reads Firebase key files and refuses anything else', () => {
    expect(sa).toMatchObject({
      projectId: 'ehans-admin',
      clientEmail: 'push@ehans-admin.iam.gserviceaccount.com',
    });
    expect(() => parseServiceAccount('nope')).toThrow(/JSON key file/);
    expect(() => parseServiceAccount(JSON.stringify({ type: 'authorized_user' }))).toThrow(
      /service_account/,
    );
    expect(() =>
      parseServiceAccount(keyFile.replace(/-----BEGIN PRIVATE KEY-----[^"]*/, 'broken')),
    ).toThrow(/private_key/);
  });
});

describe('signedJwt', () => {
  it('is an RS256 JWT for the FCM scope that the public key verifies', () => {
    const jwt = signedJwt(sa, 1_000_000);
    const [h, c, s] = jwt.split('.');
    const claims = JSON.parse(Buffer.from(c!, 'base64url').toString()) as Record<string, unknown>;
    expect(JSON.parse(Buffer.from(h!, 'base64url').toString())).toEqual({
      alg: 'RS256',
      typ: 'JWT',
    });
    expect(claims).toMatchObject({
      iss: sa.clientEmail,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      iat: 1000,
      exp: 4600,
    });
    const ok = createVerify('RSA-SHA256')
      .update(`${h}.${c}`)
      .verify(publicKey, Buffer.from(s!, 'base64url'));
    expect(ok).toBe(true);
  });
});

describe('FcmClient.send', () => {
  it('gets one access token, sends a high-priority data message and flags dead tokens', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(json(200, { access_token: 'at', expires_in: 3600 }))
      .mockResolvedValueOnce(json(200, { name: 'm1' }))
      .mockResolvedValueOnce(
        json(404, {
          error: {
            message: 'Requested entity was not found.',
            details: [{ errorCode: 'UNREGISTERED' }],
          },
        }),
      );
    const fcm = new FcmClient(sa, fetchFn as unknown as typeof fetch);
    expect(await fcm.send('tok-1', { title: 'Hi' })).toEqual({ ok: true });
    expect(await fcm.send('tok-2', { title: 'Hi' })).toMatchObject({ ok: false, gone: true });
    expect(fetchFn).toHaveBeenCalledTimes(3);
    const [url, init] = fetchFn.mock.calls[1] as [string, RequestInit];
    expect(url).toBe('https://fcm.googleapis.com/v1/projects/ehans-admin/messages:send');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer at');
    expect(JSON.parse(init.body as string)).toEqual({
      message: {
        token: 'tok-1',
        data: { title: 'Hi' },
        android: { priority: 'HIGH', ttl: '86400s' },
      },
    });
  });

  it('reports a refused key without throwing', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValue(json(400, { error_description: 'Invalid JWT Signature.' }));
    const fcm = new FcmClient(sa, fetchFn as unknown as typeof fetch);
    expect(await fcm.send('tok', {})).toEqual({
      ok: false,
      gone: false,
      error: 'Google refused the key: Invalid JWT Signature.',
    });
  });
});

describe('PushService recipients', () => {
  it('sends only to the owner and staff who can see the section, active accounts only', async () => {
    const findMany = vi.fn().mockResolvedValue([{ token: 't-owner' }, { token: 't-rakib' }]);
    const prisma = {
      adminPushToken: { findMany, deleteMany: vi.fn() },
    } as unknown as PrismaService;
    const settings = {
      get: vi.fn().mockResolvedValue({ serviceAccount: sa }),
    } as unknown as SettingsService;
    const staff = {
      list: vi.fn().mockResolvedValue([
        { id: 'owner', role: 'owner', permissions: {}, accessPaused: false, invitePending: false },
        {
          id: 'rakib',
          role: 'staff',
          permissions: { orders: 'view' },
          accessPaused: false,
          invitePending: false,
        },
        {
          id: 'mim',
          role: 'staff',
          permissions: { products: 'manage' },
          accessPaused: false,
          invitePending: false,
        },
        {
          id: 'off',
          role: 'staff',
          permissions: { orders: 'manage' },
          accessPaused: true,
          invitePending: false,
        },
      ]),
    } as unknown as StaffService;
    const push = new PushService(prisma, settings, staff);
    const send = vi.spyOn(FcmClient.prototype, 'send').mockResolvedValue({ ok: true });

    push.orderPlaced({
      number: 'EH261216ABCDE',
      customerName: 'Rahim',
      total: 1250,
      city: 'Dhaka',
      items: [{ name: 'Magic Eraser', quantity: 2, image: '/uploads/p.jpg' }],
      sendMoney: { wallet: 'bKash', trxId: '9XK2' },
    });
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2));

    expect(findMany).toHaveBeenCalledWith({
      where: { userId: { in: ['owner', 'rakib'] } },
      select: { token: true },
    });
    expect(send.mock.calls[0]![1]).toMatchObject({
      kind: 'payment',
      title: '💸 Check bKash payment · ৳1,250',
      order: 'EH261216ABCDE',
      image: '/uploads/p.jpg',
    });
    send.mockRestore();
  });
});
