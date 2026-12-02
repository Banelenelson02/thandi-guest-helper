import assert from 'node:assert/strict';
import test from 'node:test';
import { importConversationKey, openConversation, sealConversation } from '../supabase/functions/thandi-chat/conversation-state.mjs';
import { MAX_CONVERSATION_STATE_LENGTH, readLimitedBody } from '../shared/chat.mjs';

const origin = 'https://cosycornerguesthouse.co.za';
const now = 1_800_000_000_000;
const turn = (role, content) => ({ role, content });
const history = [turn('user', 'Can I swim at night?'), turn('assistant', 'The pool is closed at night.')];
const key = await importConversationKey('a1'.repeat(32));

test('authentic state continues only on its origin and expires after 30 minutes', async () => {
  const state = await sealConversation(key, origin, history, now);
  assert.deepEqual(await openConversation(key, origin, undefined, now), []);
  assert.deepEqual(await openConversation(key, origin, state, now + 1799999), history);
  assert.equal(await openConversation(key, origin, state, now + 1800000), null);
  assert.equal(await openConversation(key, 'https://www.cosycornerguesthouse.co.za', state, now), null);
  assert.equal(await openConversation(await importConversationKey('b2'.repeat(32)), origin, state, now), null);
  assert.throws(() => importConversationKey(undefined), /not configured/);
});

test('edits to contents, order, expiry or signature invalidate state', async () => {
  const state = await sealConversation(key, origin, history, now);
  const [version, payload, signature] = state.split('.');
  const original = JSON.parse(Buffer.from(payload, 'base64url'));
  for (const body of [
    { ...original, history: [history[0], turn('assistant', 'Fabricated reply')] },
    { ...original, history: [...history].reverse() },
    { ...original, expires: original.expires + 1 },
  ]) {
    const edited = Buffer.from(JSON.stringify(body)).toString('base64url');
    assert.equal(await openConversation(key, origin, `${version}.${edited}.${signature}`, now), null);
  }
  const changedSignature = (signature[0] === 'A' ? 'B' : 'A') + signature.slice(1);
  assert.equal(await openConversation(key, origin, `${version}.${payload}.${changedSignature}`, now), null);
  assert.equal(await openConversation(key, origin, state + '\n', now), null);
});

test('long conversations retain complete newest exchanges within the request cap', async () => {
  const older = Array.from({ length: 20 }, () => history).flat();
  const newest = [turn('user', '水'.repeat(2000)), turn('assistant', '池'.repeat(2000))];
  const state = await sealConversation(key, origin, [...older, ...newest], now);
  assert.ok(state.length <= MAX_CONVERSATION_STATE_LENGTH);
  const retained = await openConversation(key, origin, state, now);
  assert.ok(retained.length <= 22);
  assert.deepEqual(retained.slice(-2), newest);
  const body = { message: '水'.repeat(2000), action: 'chat', conversationState: state };
  assert.deepEqual(await readLimitedBody(new Request('https://example.test', {
    method: 'POST', body: JSON.stringify(body),
  })), body);
});
