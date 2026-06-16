import { createCipheriv, createDecipheriv, randomBytes } from "crypto";

/**
 * Authenticated symmetric encryption for Bring-Your-Own-Key provider secrets.
 *
 * Algorithm: AES-256-GCM (confidentiality + integrity). The master key comes
 * from the BYOK_ENCRYPTION_KEY env var (32 random bytes, base64-encoded) and
 * NEVER leaves the server. The database only ever stores ciphertext, so a DB
 * dump alone cannot reveal user API keys.
 *
 * Stored format (single base64 string): iv(12) || authTag(16) || ciphertext.
 */

const ALGO = "aes-256-gcm";
const IV_BYTES = 12; // GCM standard nonce length
const TAG_BYTES = 16;
const KEY_BYTES = 32; // AES-256

let cachedKey: Buffer | null = null;

/** Resolve and validate the 32-byte master key (cached after first use). */
function masterKey(): Buffer {
  if (cachedKey) return cachedKey;
  const raw = process.env.BYOK_ENCRYPTION_KEY?.trim();
  if (!raw) {
    throw new Error("BYOK_ENCRYPTION_KEY is not set. Generate one with: node -e \"console.log(require('crypto').randomBytes(32).toString('base64'))\"");
  }
  const key = Buffer.from(raw, "base64");
  if (key.length !== KEY_BYTES) {
    throw new Error(`BYOK_ENCRYPTION_KEY must decode to ${KEY_BYTES} bytes (got ${key.length}). Use a base64-encoded 32-byte key.`);
  }
  cachedKey = key;
  return key;
}

/** True when a usable encryption key is configured (without throwing). */
export function isEncryptionConfigured(): boolean {
  try {
    masterKey();
    return true;
  } catch {
    return false;
  }
}

/** Encrypt a plaintext secret. Returns a base64 blob safe to store in the DB. */
export function encryptSecret(plaintext: string): string {
  const key = masterKey();
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGO, key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, ciphertext]).toString("base64");
}

/** Decrypt a base64 blob produced by `encryptSecret`. Throws on tampering. */
export function decryptSecret(blob: string): string {
  const key = masterKey();
  const data = Buffer.from(blob, "base64");
  if (data.length < IV_BYTES + TAG_BYTES) {
    throw new Error("Ciphertext is too short or corrupted.");
  }
  const iv = data.subarray(0, IV_BYTES);
  const tag = data.subarray(IV_BYTES, IV_BYTES + TAG_BYTES);
  const ciphertext = data.subarray(IV_BYTES + TAG_BYTES);
  const decipher = createDecipheriv(ALGO, key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}

/** A non-reversible hint (last 4 chars) shown in the UI so users recognize a key. */
export function keyHint(plaintext: string): string {
  const trimmed = plaintext.trim();
  if (trimmed.length <= 4) return "••••";
  return `••••${trimmed.slice(-4)}`;
}
