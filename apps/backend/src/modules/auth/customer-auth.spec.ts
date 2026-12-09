import { UnauthorizedException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { CustomerAuthService } from './customer-auth.service.js';
import { CustomerLoginDto } from './dto/customer.dto.js';
import { LoginLimiter } from './login-limiter.js';
import { hashPassword } from './password.js';

const errorsFor = async (body: object) =>
  (
    await validate(plainToInstance(CustomerLoginDto, body), {
      whitelist: true,
      forbidNonWhitelisted: true,
    })
  ).map((e) => e.property);

describe('CustomerLoginDto (mobile number or email)', () => {
  it('takes a mobile number', async () => {
    expect(await errorsFor({ phone: '+8801712345678', password: 'x' })).toEqual([]);
  });

  it('takes an email instead', async () => {
    expect(await errorsFor({ email: ' Me@Example.com ', password: 'x' })).toEqual([]);
    expect(plainToInstance(CustomerLoginDto, { email: ' Me@Example.com ' }).email).toBe(
      'me@example.com',
    );
  });

  it('asks for the number when neither is sent, and checks what is sent', async () => {
    expect(await errorsFor({ password: 'x' })).toEqual(['phone']);
    expect(await errorsFor({ email: 'not-an-email', password: 'x' })).toEqual(['email']);
    expect(await errorsFor({ phone: '12345', password: 'x' })).toEqual(['phone']);
  });
});

describe('CustomerAuthService.login', () => {
  const setup = async () => {
    const user = {
      id: 'c1',
      name: 'Karim',
      phone: '01712345678',
      email: 'karim@example.com',
      address: null,
      district: null,
      createdAt: new Date('2026-01-01T00:00:00Z'),
      isAdmin: false,
      passwordHash: await hashPassword('right-password'),
    };
    const findUnique = vi.fn(({ where }: { where: { phone?: string; email?: string } }) =>
      Promise.resolve(where.phone === user.phone || where.email === user.email ? user : null),
    );
    const prisma = {
      user: { findUnique, update: vi.fn() },
      session: { deleteMany: vi.fn(), create: vi.fn() },
      $transaction: vi.fn(() => Promise.resolve([])),
    } as unknown as PrismaService;
    return { service: new CustomerAuthService(prisma, new LoginLimiter()), findUnique };
  };
  const meta = { ipAddress: '127.0.0.1', userAgent: 'test' };

  it('signs in by mobile number', async () => {
    const { service, findUnique } = await setup();
    const s = await service.login({ phone: '+8801712345678', password: 'right-password' }, meta);
    expect(s.customer.id).toBe('c1');
    expect(findUnique.mock.calls[0]?.[0]).toMatchObject({ where: { phone: '01712345678' } });
  });

  it('signs in by email, whatever its case', async () => {
    const { service, findUnique } = await setup();
    const s = await service.login({ email: 'KARIM@example.com', password: 'right-password' }, meta);
    expect(s.customer.phone).toBe('01712345678');
    expect(findUnique.mock.calls[0]?.[0]).toMatchObject({ where: { email: 'karim@example.com' } });
  });

  it('refuses a wrong password with the matching wording', async () => {
    const { service } = await setup();
    await expect(
      service.login({ email: 'karim@example.com', password: 'wrong' }, meta),
    ).rejects.toThrow(UnauthorizedException);
    await expect(
      service.login({ email: 'karim@example.com', password: 'wrong' }, meta),
    ).rejects.toMatchObject({ response: { message: ['The email or password is incorrect.'] } });
    await expect(
      service.login({ phone: '01712345678', password: 'wrong' }, meta),
    ).rejects.toMatchObject({
      response: { message: ['The mobile number or password is incorrect.'] },
    });
  });
});
