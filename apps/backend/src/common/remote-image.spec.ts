import { describe, expect, it } from 'vitest';
import { fetchRemoteImage, isPrivate } from './remote-image.js';

describe('remote image copy', () => {
  it('treats private, loopback and link-local addresses as private', () => {
    for (const ip of [
      '127.0.0.1',
      '10.1.2.3',
      '172.20.0.5',
      '192.168.1.1',
      '169.254.169.254',
      '100.64.0.1',
      '0.0.0.0',
      '::1',
      'fd00::1',
      'fe80::1',
      '::ffff:127.0.0.1',
    ])
      expect(isPrivate(ip), ip).toBe(true);
    for (const ip of ['8.8.8.8', '142.250.0.1', '2606:4700::1111'])
      expect(isPrivate(ip), ip).toBe(false);
  });

  it('refuses http, private IPs and odd ports before connecting', async () => {
    await expect(fetchRemoteImage('http://example.com/a.jpg', 1000)).rejects.toThrow(/https/);
    await expect(fetchRemoteImage('https://127.0.0.1/a.jpg', 1000)).rejects.toThrow(/not public/);
    await expect(fetchRemoteImage('https://[::1]/a.jpg', 1000)).rejects.toThrow(/not public/);
    await expect(fetchRemoteImage('https://example.com:8443/a.jpg', 1000)).rejects.toThrow(/https/);
    await expect(fetchRemoteImage('https://u:p@example.com/a.jpg', 1000)).rejects.toThrow(/https/);
    await expect(fetchRemoteImage('not a link', 1000)).rejects.toThrow(/not a picture link/);
  });

  it('refuses a name that resolves to a private address', async () => {
    await expect(fetchRemoteImage('https://localhost/a.jpg', 1000)).rejects.toThrow(/not public/);
  });
});
