import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanPackNotes, LANDING_LIMITS } from './landing.types.ts';

test('landing pack notes: pack sizes only, trimmed, capped, empty ones dropped', () => {
  assert.deepEqual(cleanPackNotes({ '2': ' ৳740/Pcs ', '3': '', x: 'no', '0': 'no', '4': 5 }), {
    '2': '৳740/Pcs',
  });
  assert.equal(cleanPackNotes({ '2': 'a'.repeat(200) })['2']!.length, LANDING_LIMITS.packNote);
  assert.deepEqual(cleanPackNotes(null), {});
  assert.deepEqual(cleanPackNotes(['a']), {});
  assert.deepEqual(cleanPackNotes('{"2":"x"}'), {});
});
