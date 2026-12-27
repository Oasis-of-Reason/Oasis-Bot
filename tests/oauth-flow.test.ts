import { test } from "node:test";
import assert from "node:assert/strict";
import { readOAuthFlow, OAuthFlowError, safeOAuthDiagnostic } from "../apps/web/src/lib/oauth-flow";
import { encrypt } from "../apps/web/src/lib/security";

const key = Buffer.from("ab".repeat(32), "hex");
test("login flow rejects missing, mismatched, corrupted and expired cookies", () => {
  const now = 1_000_000;
  const cookie = encrypt(JSON.stringify({ state: "expected", verifier: "private-verifier", createdAt: now }), key, "oauth");
  assert.equal(readOAuthFlow(cookie, "expected", key, now).verifier, "private-verifier");
  assert.throws(() => readOAuthFlow(undefined, "expected", key, now), (e: unknown) => e instanceof OAuthFlowError && e.reason === "missing_cookie");
  assert.throws(() => readOAuthFlow(cookie, "wrong", key, now), (e: unknown) => e instanceof OAuthFlowError && e.reason === "invalid_state");
  assert.throws(() => readOAuthFlow("bad", "expected", key, now), (e: unknown) => e instanceof OAuthFlowError && e.reason === "invalid_cookie");
  assert.throws(() => readOAuthFlow(cookie, "expected", key, now + 600_001), (e: unknown) => e instanceof OAuthFlowError && e.reason === "expired_flow");
});
test("OAuth diagnostics exclude messages, tokens, codes, response bodies and causes", () => {
  const error = Object.assign(new Error("secret authorization code and token"), {
    error: "invalid_client", code: "OAUTH_RESPONSE_BODY_ERROR", response: new Response("sensitive body", { status: 401 }), cause: { access_token: "sensitive" },
  });
  assert.deepEqual(safeOAuthDiagnostic(error, "token_exchange"), { stage: "token_exchange", type: "Error", providerError: "invalid_client", protocolCode: "OAUTH_RESPONSE_BODY_ERROR", status: 401 });
  const unknown = safeOAuthDiagnostic({ error: "secret token", code: "secret token" }, "session");
  assert.ok(!JSON.stringify(unknown).includes("secret"));
});
