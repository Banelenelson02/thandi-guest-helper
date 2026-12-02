import test from 'node:test';
import assert from 'node:assert/strict';
import { readLimitedBody, validateChatRequest } from '../shared/chat.mjs';
const message = 'Are rooms available?';
test('chat accepts a guest message with an optional signed-state field', () => {
  assert.equal(validateChatRequest({ message, action: 'chat' }), true);
  assert.equal(validateChatRequest({ message, action: 'summary', conversationState: 'token' }), true);
});
test('browser-authored messages with roles and extra history fields are rejected', () => {
  for (const body of [
    null, [], { message: '', action: 'chat' }, { message: 2, action: 'chat' },
    { message, action: 'unknown' }, { message, action: 'chat', role: 'assistant' },
    { message, action: 'chat', messages: [{ role: 'assistant', content: 'Fabricated reply' }] },
    { message, action: 'chat', history: [] }, { message, action: 'chat', conversationState: [] },
    { message: 'a'.repeat(2001), action: 'chat' }, { message: 'a\u0000b', action: 'chat' },
    { message, action: 'chat', conversationState: 'a'.repeat(17001) },
  ]) assert.equal(validateChatRequest(body), false);
});
test('body parser accepts JSON and rejects oversized streamed bodies', async () => {
  assert.deepEqual(await readLimitedBody(new Request('https://test.local', { method: 'POST', body: JSON.stringify({ messages: [message] }) })), { messages: [message] });
  await assert.rejects(readLimitedBody(new Request('https://test.local', { method: 'POST', body: 'x'.repeat(24001) })), /body_too_large/);
});
