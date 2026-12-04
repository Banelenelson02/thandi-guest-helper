import assert from "node:assert/strict";
import test from "node:test";
import { readPasswordLink } from "../src/features/owner-dashboard/password-link.ts";

test("owner invitation and recovery links retain their distinct verification types", () => {
  for (const type of ["invite", "recovery"]) {
    assert.deepEqual(readPasswordLink(`#type=${type}&token_hash=test-hash`),
      { kind: "otp", type, token_hash: "test-hash" });
  }
});

test("owner password setup supports native Supabase redirects", () => {
  assert.deepEqual(readPasswordLink("#type=invite&access_token=test-access&refresh_token=test-refresh"),
    { kind: "session", access_token: "test-access", refresh_token: "test-refresh" });
});

test("owner password setup reports incomplete and expired links without treating ordinary anchors as credentials", () => {
  assert.deepEqual(readPasswordLink("#error_code=otp_expired"), { kind: "invalid" });
  assert.deepEqual(readPasswordLink("#type=recovery&access_token=test-access"), { kind: "invalid" });
  assert.equal(readPasswordLink("#calendar"), null);
  assert.equal(readPasswordLink("#type=signup&token_hash=test-hash"), null);
});
