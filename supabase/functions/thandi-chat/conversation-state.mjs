import { isChatText, MAX_CONVERSATION_STATE_LENGTH } from "./chat.mjs";

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });
const version = "v1";
const lifetimeMs = 30 * 60 * 1000;
const maxHistoryMessages = 22;

function encode(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function decode(value) {
  const bytes = Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), (char) => char.charCodeAt(0));
  if (encode(bytes) !== value) throw new Error("Non-canonical base64url");
  return bytes;
}

/** The deployment secret is 32 random bytes, encoded as 64 hex characters. */
export function importConversationKey(secret) {
  if (typeof secret !== "string" || !/^[a-f0-9]{64}$/i.test(secret)) {
    throw new Error("Chat conversation signing is not configured");
  }
  const bytes = Uint8Array.from(secret.match(/../g), (byte) => Number.parseInt(byte, 16));
  return crypto.subtle.importKey("raw", bytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

function signingInput(origin, payload) {
  return encoder.encode(`thandi-chat:${version}\n${origin}\n${payload}`);
}

export async function sealConversation(key, origin, messages, now = Date.now()) {
  // Keep whole exchanges and leave room for a worst-case JSON-escaped new
  // 2,000-character message within the existing 24,000-byte request limit.
  let history = messages.slice(-maxHistoryMessages);
  let payload = encode(encoder.encode(JSON.stringify({ expires: now + lifetimeMs, history })));
  while (version.length + 2 + payload.length + 43 > MAX_CONVERSATION_STATE_LENGTH) {
    history = history.slice(2);
    payload = encode(encoder.encode(JSON.stringify({ expires: now + lifetimeMs, history })));
  }
  const signature = await crypto.subtle.sign("HMAC", key, signingInput(origin, payload));
  return `${version}.${payload}.${encode(new Uint8Array(signature))}`;
}

export async function openConversation(key, origin, token, now = Date.now()) {
  if (token === undefined) return [];
  if (typeof token !== "string" || token.length > MAX_CONVERSATION_STATE_LENGTH) return null;
  const match = /^v1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]{43})$/.exec(token);
  if (!match || match[0] !== token) return null;
  const [, payload, signature] = match;

  try {
    if (!(await crypto.subtle.verify("HMAC", key, decode(signature), signingInput(origin, payload)))) return null;
    const { expires, history } = JSON.parse(decoder.decode(decode(payload)));
    if (!Number.isSafeInteger(expires) || expires <= now || expires > now + lifetimeMs) return null;
    if (!Array.isArray(history) || history.length > maxHistoryMessages || history.length % 2 !== 0) return null;
    if (!history.every((turn, index) => turn?.role === (index % 2 === 0 ? "user" : "assistant") && isChatText(turn.content))) return null;
    return history;
  } catch {
    return null;
  }
}
