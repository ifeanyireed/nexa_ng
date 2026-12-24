import crypto from "crypto";
import { createMetaAdapter } from "./meta";
import { linkedinAdapter } from "./linkedin";
import { xAdapter } from "./x";
import {
  SOCIAL_PROVIDER_CATALOG,
  type SocialPlatformAdapter,
  type SocialProviderKey,
} from "./types";

const instagramAdapter = createMetaAdapter("instagram");
const facebookAdapter = createMetaAdapter("facebook");

export function getSocialAdapter(provider: string): SocialPlatformAdapter | null {
  const clean = (provider || "").toLowerCase().trim() as SocialProviderKey;
  switch (clean) {
    case "instagram":
      return instagramAdapter;
    case "facebook":
      return facebookAdapter;
    case "linkedin":
      return linkedinAdapter;
    case "x":
      return xAdapter;
    default:
      return null;
  }
}

export function isProviderConfigured(provider: SocialProviderKey): {
  configured: boolean;
  missingEnvVars: string[];
} {
  const meta = SOCIAL_PROVIDER_CATALOG.find((p) => p.provider === provider);
  if (!meta) return { configured: false, missingEnvVars: [] };

  const missingEnvVars = meta.requiredEnvVars.filter((envKey) => {
    const val = (process.env[envKey] || "").trim();
    return !val || val.toUpperCase().startsWith("AWAITING");
  });

  return {
    configured: missingEnvVars.length === 0,
    missingEnvVars,
  };
}

export function listProviderStatuses() {
  return SOCIAL_PROVIDER_CATALOG.map((item) => {
    const check = isProviderConfigured(item.provider);
    return {
      ...item,
      configured: check.configured,
      missingEnvVars: check.missingEnvVars,
    };
  });
}

export function generatePkcePair(): {
  codeVerifier: string;
  codeChallenge: string;
} {
  const codeVerifier = crypto.randomBytes(32).toString("base64url");
  const codeChallenge = crypto
    .createHash("sha256")
    .update(codeVerifier)
    .digest("base64url");
  return { codeVerifier, codeChallenge };
}

export * from "./types";
