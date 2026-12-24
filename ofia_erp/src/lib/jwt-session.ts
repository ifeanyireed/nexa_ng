export const JWT_SESSION_TTL_SECONDS = 24 * 60 * 60; // 24 hours

function decodeBase64UrlToString(segment: string): string {
  const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + "=".repeat(padLen);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function decodeBase64UrlToBytes(segment: string): Uint8Array {
  const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + "=".repeat(padLen);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function unwrapRawToken(rawToken: string | null | undefined): string {
  if (!rawToken || typeof rawToken !== "string") return "";
  let token = rawToken.trim();
  if (!token) return "";
  try {
    if (token.includes("%")) {
      token = decodeURIComponent(token).trim();
    }
  } catch {
    // Keep original trimmed token if decodeURIComponent fails
  }
  if (token.toLowerCase().startsWith("bearer ")) {
    token = token.slice(7).trim();
  }
  return token;
}

export function parseJwtPayload(
  rawToken: string | null | undefined
): Record<string, any> | null {
  const token = unwrapRawToken(rawToken);
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return null;
  try {
    const jsonStr = decodeBase64UrlToString(parts[1]);
    const parsed = JSON.parse(jsonStr);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export function getJwtExpiryEpochSeconds(
  rawToken: string | null | undefined,
  maxTtlSeconds = JWT_SESSION_TTL_SECONDS
): number | null {
  const payload = parseJwtPayload(rawToken);
  if (!payload) return null;

  const exp = typeof payload.exp === "number" && Number.isFinite(payload.exp) ? payload.exp : null;
  const iat = typeof payload.iat === "number" && Number.isFinite(payload.iat) ? payload.iat : null;

  if (exp !== null && iat !== null) {
    return Math.min(exp, iat + maxTtlSeconds);
  }
  if (exp !== null) return exp;
  if (iat !== null) return iat + maxTtlSeconds;
  return null;
}

export function isJwtValidAndUnexpired(
  rawToken: string | null | undefined,
  maxTtlSeconds = JWT_SESSION_TTL_SECONDS
): boolean {
  const expiry = getJwtExpiryEpochSeconds(rawToken, maxTtlSeconds);
  if (expiry === null) return false;
  const nowSeconds = Math.floor(Date.now() / 1000);
  return nowSeconds < expiry;
}

export function getRemainingJwtSeconds(
  rawToken: string | null | undefined,
  maxTtlSeconds = JWT_SESSION_TTL_SECONDS
): number {
  const expiry = getJwtExpiryEpochSeconds(rawToken, maxTtlSeconds);
  if (expiry === null) return 0;
  const nowSeconds = Math.floor(Date.now() / 1000);
  return Math.max(0, Math.min(maxTtlSeconds, expiry - nowSeconds));
}

export async function verifyJwtSignatureHS256(
  rawToken: string,
  secret: string
): Promise<boolean> {
  const token = unwrapRawToken(rawToken);
  const parts = token.split(".");
  if (parts.length !== 3 || !secret) return false;

  try {
    const headerJson = decodeBase64UrlToString(parts[0]);
    const header = JSON.parse(headerJson);
    if (!header || header.alg !== "HS256") return false;

    const subtle = globalThis.crypto?.subtle;
    if (!subtle) return false;

    const encoder = new TextEncoder();
    const key = await subtle.importKey(
      "raw",
      encoder.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );

    const signatureBytes = decodeBase64UrlToBytes(parts[2]);
    const sigBuffer = signatureBytes.buffer.slice(
      signatureBytes.byteOffset,
      signatureBytes.byteOffset + signatureBytes.byteLength
    ) as ArrayBuffer;

    return await subtle.verify(
      "HMAC",
      key,
      sigBuffer,
      encoder.encode(`${parts[0]}.${parts[1]}`)
    );
  } catch {
    return false;
  }
}

export async function validateSessionTokenEdge(
  rawToken: string | null | undefined,
  secret?: string
): Promise<{
  valid: boolean;
  reason?: "missing" | "malformed" | "expired" | "invalid_signature";
  payload?: Record<string, any>;
}> {
  const token = unwrapRawToken(rawToken);
  if (!token) {
    return { valid: false, reason: "missing" };
  }

  const payload = parseJwtPayload(token);
  if (!payload) {
    return { valid: false, reason: "malformed" };
  }

  if (!isJwtValidAndUnexpired(token, JWT_SESSION_TTL_SECONDS)) {
    return { valid: false, reason: "expired", payload };
  }

  if (secret && secret.trim()) {
    const sigOk = await verifyJwtSignatureHS256(token, secret.trim());
    if (!sigOk) {
      return { valid: false, reason: "invalid_signature", payload };
    }
  }

  return { valid: true, payload };
}

export function clearClientSessionStorageAndCookies(): void {
  if (typeof window === "undefined") return;

  const keysToRemove = [
    "nexa_token",
    "nexa_auth_token",
    "erp_current_user",
    "nexa_user_role",
    "nexa_user_email",
    "nexa_user_name",
    "nexa_org_id",
    "nexa_user_department",
    "erp_user_department",
    "nexa_assigned_pages",
  ];
  for (const key of keysToRemove) {
    try {
      localStorage.removeItem(key);
    } catch {}
  }
  try {
    sessionStorage.clear();
  } catch {}

  const isOfiaDomain = window.location.hostname.endsWith("ofia.ng");
  const domainAttr = isOfiaDomain ? "; domain=.ofia.ng" : "";
  const cookieClear = "=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT";
  const cookieNames = [
    "nexa_auth_token",
    "nexa_user_role",
    "nexa_user_email",
    "nexa_user_name",
    "nexa_assigned_pages",
    "ofia_superadmin_jwt",
  ];
  for (const name of cookieNames) {
    document.cookie = `${name}${cookieClear}${domainAttr}`;
    document.cookie = `${name}${cookieClear}`;
  }
}

export function clearExpiredClientSessionAndRedirect(returnPath?: string): void {
  if (typeof window === "undefined") return;
  clearClientSessionStorageAndCookies();

  const currentPath = window.location.pathname || "/";
  if (currentPath === "/login") return;

  const targetReturn =
    returnPath && returnPath !== "/login"
      ? returnPath
      : `${currentPath}${window.location.search || ""}`;
  const returnParam =
    targetReturn && targetReturn !== "/login"
      ? `&returnUrl=${encodeURIComponent(targetReturn)}`
      : "";
  window.location.replace(`/login?expired=1${returnParam}`);
}
