import { test } from "node:test";
import assert from "node:assert/strict";
import { encrypt, decrypt, encryptionKey, hashToken, sessionToken, safeEqual, isSameOrigin } from "../apps/web/src/lib/security";

test("session identifiers are random and stored as hashes", () => {
  const first = sessionToken(); const second = sessionToken();
  assert.match(first, /^[\w-]{43}$/); assert.notEqual(first, second);
  assert.match(hashToken(first), /^[a-f0-9]{64}$/); assert.notEqual(hashToken(first), first);
});
test("OAuth encryption rejects tampering, the wrong key and a different purpose", () => {
  const key = encryptionKey("ab".repeat(32)); const encrypted = encrypt("sensitive-value", key, "session-id");
  assert.equal(decrypt(encrypted, key, "session-id"), "sensitive-value");
  assert.ok(!encrypted.includes("sensitive-value"));
  assert.notEqual(encrypted, encrypt("sensitive-value", key, "session-id"));
  assert.throws(() => decrypt(encrypted, encryptionKey("cd".repeat(32)), "session-id"));
  assert.throws(() => decrypt(encrypted, key, "another-session"));
  const parts = encrypted.split("."); const body = Buffer.from(parts[2], "base64url"); body[0] ^= 1; parts[2] = body.toString("base64url");
  assert.throws(() => decrypt(parts.join("."), key, "session-id"));
  assert.throws(() => encryptionKey("short"));
});
test("state comparison and same-origin logout reject attacker values", () => {
  assert.equal(safeEqual("expected-state", "expected-state"), true);
  assert.equal(safeEqual("expected-state", "wrong"), false);
  assert.equal(safeEqual("expected-state", "expected-statf"), false);
  assert.equal(isSameOrigin("https://community.example.com", "https://community.example.com"), true);
  assert.equal(isSameOrigin("https://attacker.example", "https://community.example.com"), false);
  assert.equal(isSameOrigin(null, "https://community.example.com"), false);
});
