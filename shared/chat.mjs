export const MAX_CONVERSATION_STATE_LENGTH = 17000;

export function isChatText(value) {
  return typeof value === 'string' && value.length <= 2000 && value.isWellFormed()
    && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value) && Boolean(value.trim());
}

/** The only browser-authored turn has an implicit user role. */
export function validateChatRequest(body) {
  return Boolean(body && typeof body === 'object' && !Array.isArray(body)
    && Object.keys(body).every((key) => ['message', 'action', 'conversationState'].includes(key))
    && isChatText(body.message)
    && (body.action === 'chat' || body.action === 'summary')
    && (body.conversationState === undefined || (typeof body.conversationState === 'string'
      && body.conversationState.length > 0 && body.conversationState.length <= MAX_CONVERSATION_STATE_LENGTH)));
}
export async function readLimitedBody(req, maxBytes = 24000) {
  if (!req.body) throw new Error('missing_body');
  const reader = req.body.getReader();
  const chunks = []; let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) { await reader.cancel(); throw new Error('body_too_large'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return JSON.parse(new TextDecoder().decode(bytes));
}

/** A guest can request a summary in chat without pressing the summary button. */
export function wantsBookingSummary(action, lastUserMessage) {
  if (action === 'summary') return true;
  if (typeof lastUserMessage !== 'string') return false;
  return /\b(?:prepare|show|give|create|generate|make|see)\b.{0,60}\b(?:booking\s+)?summary\b/i.test(lastUserMessage)
    || /\b(?:booking\s+)?summary\b.{0,40}\bplease\b/i.test(lastUserMessage);
}
