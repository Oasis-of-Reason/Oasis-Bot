import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";

export function sessionToken(): string { return randomBytes(32).toString("base64url"); }
export function hashToken(token: string): string { return createHash("sha256").update(token).digest("hex"); }
export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a); const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
export function encryptionKey(hex: string): Buffer {
  if (!/^[a-f\d]{64}$/i.test(hex)) throw new Error("TOKEN_ENCRYPTION_KEY must contain 32 random bytes encoded as 64 hex characters");
  return Buffer.from(hex, "hex");
}
export function encrypt(value: string, key: Buffer, purpose: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(purpose));
  const body = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), body].map(part => part.toString("base64url")).join(".");
}
export function decrypt(value: string, key: Buffer, purpose: string): string {
  const parts = value.split(".");
  if (parts.length !== 3) throw new Error("Invalid encrypted value");
  const [iv, tag, body] = parts.map(part => Buffer.from(part, "base64url"));
  if (iv.length !== 12 || tag.length !== 16) throw new Error("Invalid encrypted value");
  const cipher = createDecipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(purpose)); cipher.setAuthTag(tag);
  return Buffer.concat([cipher.update(body), cipher.final()]).toString("utf8");
}
export function isSameOrigin(origin: string | null, appUrl: string): boolean {
  return origin === new URL(appUrl).origin;
}
