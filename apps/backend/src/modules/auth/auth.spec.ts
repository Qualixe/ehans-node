import { LoginLimiter, waitText } from './login-limiter.js';
import { LoginThrottle } from './login-throttle.js';
import { DUMMY_PASSWORD_HASH, hashPassword, verifyPassword } from './password.js';
import { effectivePermissions, toAdminUser, type UserAccessRow } from './permissions.js';

const row = (over: Partial<UserAccessRow>): UserAccessRow => ({
  id: 'u1',
  name: 'Rahim Uddin',
  email: 'staff@example.com',
  isAdmin: true,
  role: 'STAFF',
  permissions: null,
  ...over,
});

describe('password hashing', () => {
  it('verifies the right password and rejects others', async () => {
    const hash = await hashPassword('correct horse battery');
    expect(hash.startsWith('scrypt$')).toBe(true);
    await expect(verifyPassword('correct horse battery', hash)).resolves.toBe(true);
    await expect(verifyPassword('wrong password!', hash)).resolves.toBe(false);
  });

  it('salts every hash', async () => {
    expect(await hashPassword('same-password')).not.toBe(await hashPassword('same-password'));
  });

  it('never matches the dummy or malformed hashes', async () => {
    await expect(verifyPassword('anything', DUMMY_PASSWORD_HASH)).resolves.toBe(false);
    await expect(verifyPassword('anything', 'bcrypt$whatever')).resolves.toBe(false);
  });
});

describe('effectivePermissions (glowy User::permissionMap)', () => {
  it('gives the owner every section', () => {
    const p = effectivePermissions(row({ role: 'OWNER' }));
    expect(Object.values(p).every((level) => level === 'manage')).toBe(true);
    expect(Object.keys(p)).toHaveLength(11);
  });

  it('reads the staff map and ignores unknown sections and levels', () => {
    expect(
      effectivePermissions(
        row({ permissions: { orders: 'manage', products: 'view', hacking: 'manage', pos: 'all' } }),
      ),
    ).toEqual({ orders: 'manage', products: 'view' });
  });

  it('treats an old plain list as full access', () => {
    expect(effectivePermissions(row({ permissions: ['orders', 'inventory'] }))).toEqual({
      orders: 'manage',
      inventory: 'manage',
    });
  });

  it('gives non-admins nothing', () => {
    expect(effectivePermissions(row({ isAdmin: false, role: 'OWNER' }))).toEqual({});
  });

  it('maps the role for the API', () => {
    expect(toAdminUser(row({ role: 'OWNER' })).role).toBe('owner');
  });
});

describe('LoginThrottle', () => {
  it('locks a key after 5 failures for the rest of the minute', () => {
    let now = 0;
    const throttle = new LoginThrottle(5, 60_000, () => now);
    for (let i = 0; i < 4; i++) throttle.hit('a@example.com');
    expect(throttle.retryAfter('a@example.com')).toBe(0);
    throttle.hit('a@example.com');
    now = 15_000;
    expect(throttle.retryAfter('a@example.com')).toBe(45);
    expect(throttle.retryAfter('b@example.com')).toBe(0);
    now = 60_000;
    expect(throttle.retryAfter('a@example.com')).toBe(0);
  });

  it('clears on success', () => {
    const throttle = new LoginThrottle(1, 60_000, () => 0);
    throttle.hit('a');
    throttle.clear('a');
    expect(throttle.retryAfter('a')).toBe(0);
  });
});

describe('LoginLimiter (Fraud & security sign-in limits)', () => {
  const make = (limits: Parameters<LoginLimiter['configure']>[0]) => {
    const clock = { t: 0 };
    const l = new LoginLimiter();
    l.now = () => clock.t;
    l.configure(limits);
    return { l, clock };
  };

  it('locks an account for the set minutes after the set wrong tries', () => {
    const { l, clock } = make({ loginMaxAttempts: 3, loginLockMinutes: 10, loginIpMax: 0 });
    l.fail('admin', 'a@example.com', '1.1.1.1');
    l.fail('admin', 'a@example.com', '1.1.1.1');
    expect(l.retryAfter('admin', 'a@example.com')).toBe(0);
    l.fail('admin', 'a@example.com', '1.1.1.1');
    clock.t = 60_000;
    expect(l.retryAfter('admin', 'a@example.com')).toBe(540);
    expect(() => l.assertAllowed('admin', 'a@example.com')).toThrow(/9 minutes/);
    // staff and customers are counted apart, and other accounts are free
    expect(l.retryAfter('customer', 'a@example.com')).toBe(0);
    expect(l.retryAfter('admin', 'b@example.com')).toBe(0);
    clock.t = 600_000;
    expect(l.retryAfter('admin', 'a@example.com')).toBe(0);
  });

  it('forgets wrong tries older than the lock window, and a right password clears them', () => {
    const { l, clock } = make({ loginMaxAttempts: 3, loginLockMinutes: 1, loginIpMax: 0 });
    l.fail('customer', '01712345678');
    l.fail('customer', '01712345678');
    clock.t = 61_000;
    l.fail('customer', '01712345678');
    expect(l.retryAfter('customer', '01712345678')).toBe(0);
    l.fail('customer', '01712345678');
    l.succeed('customer', '01712345678');
    l.fail('customer', '01712345678');
    expect(l.retryAfter('customer', '01712345678')).toBe(0);
  });

  it('locks a network guessing many accounts; success on one account does not reset it', () => {
    const { l } = make({ loginMaxAttempts: 5, loginLockMinutes: 15, loginIpMax: 4 });
    for (let i = 0; i < 4; i++) {
      l.fail('admin', `u${i}@example.com`, '9.9.9.9');
      l.succeed('admin', `u${i}@example.com`);
    }
    expect(l.retryAfter('admin', 'new@example.com', '9.9.9.9')).toBe(900);
    expect(l.retryAfter('admin', 'new@example.com', '8.8.8.8')).toBe(0);
  });

  it('keeps settings inside the bounds', () => {
    const { l } = make({ loginMaxAttempts: 1, loginLockMinutes: 99_999, loginIpMax: -3 });
    expect(l.current()).toEqual({ loginMaxAttempts: 3, loginLockMinutes: 1440, loginIpMax: 0 });
  });

  it('words the wait', () => {
    expect(waitText(45)).toBe('45 seconds');
    expect(waitText(900)).toBe('15 minutes');
    expect(waitText(86_400)).toBe('24 hours');
  });
});
