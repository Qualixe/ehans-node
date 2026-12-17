import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ORDER_STATUSES } from './admin.types.ts';
import { PANEL_TABS, parseBlockValue } from './order-panel.types.ts';

test('block list: phone numbers are stored as 01XXXXXXXXX', () => {
  for (const raw of [
    '01712345678',
    '+8801712345678',
    '8801712345678',
    '017-1234 5678',
    '1712345678',
  ])
    assert.deepEqual(parseBlockValue(raw), { kind: 'phone', value: '01712345678' }, raw);
});

test('block list: IPv4 and IPv6 addresses', () => {
  assert.deepEqual(parseBlockValue(' 103.112.4.20 '), { kind: 'ip', value: '103.112.4.20' });
  assert.deepEqual(parseBlockValue('2001:DB8::1'), { kind: 'ip', value: '2001:db8::1' });
});

test('block list: anything else is refused', () => {
  for (const raw of ['', 'hello', '0171234567', '01212345678', '300.1.1.1', 'type', '12:30'])
    assert.equal(parseBlockValue(raw), null, raw);
});

test('panel tabs: all, every status in order, then the extra tabs', () => {
  assert.deepEqual(PANEL_TABS, ['all', ...ORDER_STATUSES, 'dup', 'blocked', 'unprinted']);
});
