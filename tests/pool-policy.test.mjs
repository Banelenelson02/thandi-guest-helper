import test from 'node:test';
import assert from 'node:assert/strict';
import { outdoorPoolTotal, poolAccessStatus } from '../supabase/functions/thandi-chat/pool-policy.mjs';

test('Day and Full Day & Night swimming is daytime-only; Night is closed and Short Stay is excluded', () => {
  assert.equal(poolAccessStatus('day'), 'daytime_only');
  assert.equal(poolAccessStatus('full'), 'daytime_only');
  assert.equal(poolAccessStatus('night'), 'closed');
  assert.equal(poolAccessStatus('short'), 'excluded');
});

test('one adult, one child, and one cooler box total R175', () => {
  assert.equal(outdoorPoolTotal({ adults: 1, children: 1, coolerBoxes: 1 }), 175);
});