import crypto from "crypto";

const CIPHER_PREFIX = "enc:social:v1:";

function getConfiguredVaultSecret(): string {
  const raw = (process.env.SOCIAL_VAULT_SECRET || "").trim();
  if (!raw || raw.toUpperCase().startsWith("AWAITING")) {
    return "";
  }
  return raw;
}

/**
 * Returns true when SOCIAL_VAULT_SECRET is configured in the server environment.
 */
export function isSocialVaultConfigured(): boolean {
  return Boolean(getConfiguredVaultSecret());
}

function getVaultKey(): Buffer {
  const secret = getConfiguredVaultSecret();
  if (!secret) {
    throw new Error(
      "[Social Vault] SOCIAL_VAULT_SECRET environment variable is required to encrypt or decrypt OAuth tokens."
    );
  }
  return crypto.createHash("sha256").update(secret).digest();
}

/**
 * Encrypts a social OAuth access or refresh token using AES-256-GCM.
 */
export function encryptSocialToken(plainText: string): string {
  const clean = (plainText || "").trim();
  if (!clean) return "";
  if (clean.startsWith(CIPHER_PREFIX)) return clean;

  const iv = crypto.randomBytes(12);
  const key = getVaultKey();
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(clean, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${CIPHER_PREFIX}${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

/**
 * Decrypts a social OAuth token encrypted with encryptSocialToken.
 */
export function decryptSocialToken(cipherText: string): string {
  const clean = (cipherText || "").trim();
  if (!clean) return "";
  if (!clean.startsWith(CIPHER_PREFIX)) return clean;

  const payload = clean.slice(CIPHER_PREFIX.length);
  const parts = payload.split(":");
  if (parts.length !== 3) {
    throw new Error("[Social Vault] Malformed encrypted token payload.");
  }

  const iv = Buffer.from(parts[0], "hex");
  const tag = Buffer.from(parts[1], "hex");
  const encrypted = Buffer.from(parts[2], "hex");
  const key = getVaultKey();
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString("utf8");
}

/**
 * Returns a safe masked representation of a token for diagnostics (never full secret).
 */
export function maskSocialToken(token: string): string {
  const clean = (token || "").trim();
  if (!clean) return "";
  if (clean.length <= 8) return "••••••••";
  return `${clean.slice(0, 4)}••••${clean.slice(-4)}`;
}
