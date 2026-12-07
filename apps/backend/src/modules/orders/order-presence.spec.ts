import type { AdminUser } from '@ehans/shared';
import { describe, expect, it } from 'vitest';
import { OrderPresenceService, PRESENCE_TTL_MS } from './order-presence.service.js';

const admin = (id: string, name: string) =>
  ({ id, name, email: null, role: 'staff', permissions: {}, avatar: null }) as AdminUser;
const rahim = admin('a', 'Rahim');
const karim = admin('b', 'Karim');

describe('OrderPresenceService', () => {
  it('tells each viewer about the others, not themselves', () => {
    const p = new OrderPresenceService();
    expect(p.heartbeat('EH1', rahim, 0)).toEqual([]);
    expect(p.heartbeat('EH1', karim, 1000).map((v) => v.name)).toEqual(['Rahim']);
    expect(p.heartbeat('EH1', rahim, 2000).map((v) => v.name)).toEqual(['Karim']);
    expect(p.all('a', 2000)).toEqual({ EH1: [expect.objectContaining({ name: 'Karim' })] });
  });

  it('keeps the first open time across heartbeats', () => {
    const p = new OrderPresenceService();
    p.heartbeat('EH1', rahim, 0);
    p.heartbeat('EH1', rahim, 10_000);
    expect(p.heartbeat('EH1', karim, 11_000)[0]!.since).toBe(new Date(0).toISOString());
  });

  it('drops viewers who leave or stop sending heartbeats', () => {
    const p = new OrderPresenceService();
    p.heartbeat('EH1', rahim, 0);
    p.heartbeat('EH2', karim, 0);
    p.leave('EH2', 'b');
    expect(p.all('x', 1000)).toEqual({ EH1: [expect.anything()] });
    expect(p.all('x', PRESENCE_TTL_MS + 1)).toEqual({});
  });
});
