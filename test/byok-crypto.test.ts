import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomBytes } from "crypto";

describe("byok crypto (AES-256-GCM)", () => {
  let encryptSecret: typeof import("../lib/crypto/byok").encryptSecret;
  let decryptSecret: typeof import("../lib/crypto/byok").decryptSecret;
  let keyHint: typeof import("../lib/crypto/byok").keyHint;
  let isEncryptionConfigured: typeof import("../lib/crypto/byok").isEncryptionConfigured;
  const original = process.env.BYOK_ENCRYPTION_KEY;

  beforeAll(async () => {
    process.env.BYOK_ENCRYPTION_KEY = randomBytes(32).toString("base64");
    const mod = await import("../lib/crypto/byok");
    encryptSecret = mod.encryptSecret;
    decryptSecret = mod.decryptSecret;
    keyHint = mod.keyHint;
    isEncryptionConfigured = mod.isEncryptionConfigured;
  });

  afterAll(() => {
    process.env.BYOK_ENCRYPTION_KEY = original;
  });

  it("reports configured when a valid key is present", () => {
    expect(isEncryptionConfigured()).toBe(true);
  });

  it("round-trips a secret", () => {
    const secret = "sk-test-1234567890abcdef";
    const blob = encryptSecret(secret);
    expect(blob).not.toContain(secret);
    expect(decryptSecret(blob)).toBe(secret);
  });

  it("produces a unique ciphertext each time (random IV)", () => {
    const a = encryptSecret("same-value");
    const b = encryptSecret("same-value");
    expect(a).not.toBe(b);
  });

  it("fails to decrypt tampered ciphertext", () => {
    const blob = encryptSecret("sensitive");
    const bytes = Buffer.from(blob, "base64");
    bytes[bytes.length - 1] ^= 0xff;
    expect(() => decryptSecret(bytes.toString("base64"))).toThrow();
  });

  it("creates a masked hint that hides the key", () => {
    expect(keyHint("sk-abcd1234wxyz")).toBe("••••wxyz");
    expect(keyHint("ab")).toBe("••••");
  });
});
