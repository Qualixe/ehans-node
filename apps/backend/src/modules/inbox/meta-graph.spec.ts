import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { failedStatuses, localPhone, parseWebhook, validSignature } from './meta-graph.js';

describe('Meta webhook', () => {
  it('accepts only bodies signed with the app secret', () => {
    const raw = Buffer.from('{"object":"page"}');
    const sig = `sha256=${createHmac('sha256', 'secret').update(raw).digest('hex')}`;
    expect(validSignature(raw, sig, 'secret')).toBe(true);
    expect(validSignature(raw, sig, 'other')).toBe(false);
    expect(validSignature(Buffer.from('{"object":"x"}'), sig, 'secret')).toBe(false);
    expect(validSignature(raw, undefined, 'secret')).toBe(false);
    expect(validSignature(raw, sig, '')).toBe(false);
  });

  it('reads Messenger messages, echoes and attachments', () => {
    const out = parseWebhook({
      object: 'page',
      entry: [
        {
          messaging: [
            {
              sender: { id: 'PSID1' },
              recipient: { id: 'PAGE' },
              timestamp: 1764500000000,
              message: { mid: 'm1', text: 'Is this in stock?' },
            },
            {
              sender: { id: 'PAGE' },
              recipient: { id: 'PSID1' },
              timestamp: 1764500005000,
              message: { mid: 'm2', text: 'Yes', is_echo: true },
            },
            {
              sender: { id: 'PSID1' },
              recipient: { id: 'PAGE' },
              timestamp: 1764500009000,
              message: {
                mid: 'm3',
                attachments: [{ type: 'image', payload: { url: 'https://cdn.example.com/a.jpg' } }],
              },
            },
            // a read receipt: not a message
            { sender: { id: 'PSID1' }, recipient: { id: 'PAGE' }, read: { watermark: 1 } },
          ],
        },
      ],
    });
    expect(out.map((m) => [m.channel, m.customerId, m.echo, m.text])).toEqual([
      ['messenger', 'PSID1', false, 'Is this in stock?'],
      ['messenger', 'PSID1', true, 'Yes'],
      ['messenger', 'PSID1', false, null],
    ]);
    expect(out[2]!.attachments).toEqual([{ type: 'image', url: 'https://cdn.example.com/a.jpg' }]);
  });

  it('reads WhatsApp messages with the profile name, and failed deliveries', () => {
    const body = {
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            {
              value: {
                contacts: [{ wa_id: '8801712345678', profile: { name: 'Rina' } }],
                messages: [
                  {
                    from: '8801712345678',
                    id: 'wamid.1',
                    timestamp: '1764500000',
                    type: 'text',
                    text: { body: 'Price?' },
                  },
                  {
                    from: '8801712345678',
                    id: 'wamid.2',
                    timestamp: '1764500001',
                    type: 'image',
                    image: { caption: 'this one' },
                  },
                ],
                statuses: [
                  {
                    id: 'wamid.out1',
                    status: 'failed',
                    errors: [{ title: 'Re-engagement message' }],
                  },
                ],
              },
            },
          ],
        },
      ],
    };
    const out = parseWebhook(body);
    expect(out[0]).toMatchObject({
      channel: 'whatsapp',
      customerId: '8801712345678',
      name: 'Rina',
      text: 'Price?',
    });
    expect(out[1]).toMatchObject({ text: 'this one', attachments: [{ type: 'image', url: null }] });
    expect(failedStatuses(body)).toEqual([
      { externalId: 'wamid.out1', error: 'Re-engagement message' },
    ]);
    expect(localPhone('8801712345678')).toBe('01712345678');
    expect(localPhone('447700900123')).toBe('447700900123');
  });
});
