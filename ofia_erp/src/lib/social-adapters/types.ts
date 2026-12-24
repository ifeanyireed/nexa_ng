export type SocialProviderKey =
  | "instagram"
  | "facebook"
  | "tiktok"
  | "x"
  | "linkedin"
  | "youtube"
  | "whatsapp";

export interface OAuthTokenBundle {
  accessToken: string;
  refreshToken?: string;
  expiresInSeconds?: number;
  scopes?: string[];
  tokenType?: string;
}

export interface SocialAccountProfile {
  externalAccountId: string;
  accountHandle: string;
  displayName: string;
  avatarUrl?: string;
  metadata?: Record<string, any>;
}

export interface NormalizedPostPayload {
  caption: string;
  mediaUrls?: string[];
  postType?: "feed" | "reel" | "story" | "carousel" | "thread";
  linkUrl?: string;
}

export interface NormalizedInboxItem {
  externalThreadId: string;
  externalMessageId: string;
  messageType: "dm" | "comment" | "mention";
  senderHandle: string;
  senderName: string;
  body: string;
  createdAt: string;
}

export interface NormalizedMetrics {
  impressions: number;
  reach: number;
  engagements: number;
  linkClicks: number;
}

export interface SocialPlatformAdapter {
  provider: SocialProviderKey;
  getAuthUrl(state: string, redirectUri: string, codeChallenge?: string): string;
  exchangeCode(
    code: string,
    redirectUri: string,
    codeVerifier?: string
  ): Promise<OAuthTokenBundle>;
  refreshToken(refreshToken: string): Promise<OAuthTokenBundle>;
  fetchProfile(accessToken: string): Promise<SocialAccountProfile>;
  publishPost?(
    accessToken: string,
    payload: NormalizedPostPayload,
    accountMeta?: { externalAccountId: string; metadata?: Record<string, any> }
  ): Promise<{ externalPostId: string; permalink?: string }>;
  fetchInbox?(accessToken: string, since?: string): Promise<NormalizedInboxItem[]>;
  replyToInboxItem?(
    accessToken: string,
    itemId: string,
    text: string
  ): Promise<{ externalMessageId: string }>;
  fetchPostMetrics?(
    accessToken: string,
    externalPostId: string
  ): Promise<NormalizedMetrics>;
  verifyWebhookSignature?(rawBody: string, headers: Headers): boolean;
}

export interface SocialProviderCatalogItem {
  provider: SocialProviderKey;
  name: string;
  color: string;
  description: string;
  oauthSupported: boolean;
  requiredEnvVars: string[];
  supportsManualToken: boolean;
}

export const SOCIAL_PROVIDER_CATALOG: SocialProviderCatalogItem[] = [
  {
    provider: "instagram",
    name: "Instagram Business",
    color: "#E1306C",
    description: "Reels, feed carousels, story replies, and comment-to-DM automation via Meta Graph API.",
    oauthSupported: true,
    requiredEnvVars: ["META_APP_ID", "META_APP_SECRET"],
    supportsManualToken: true,
  },
  {
    provider: "facebook",
    name: "Facebook Pages",
    color: "#1877F2",
    description: "Page posts, Messenger inbox, and lead-gen comments via Meta Graph API.",
    oauthSupported: true,
    requiredEnvVars: ["META_APP_ID", "META_APP_SECRET"],
    supportsManualToken: true,
  },
  {
    provider: "linkedin",
    name: "LinkedIn",
    color: "#0A66C2",
    description: "B2B company page publishing, executive thought leadership, and lead attribution.",
    oauthSupported: true,
    requiredEnvVars: ["LINKEDIN_CLIENT_ID", "LINKEDIN_CLIENT_SECRET"],
    supportsManualToken: true,
  },
  {
    provider: "x",
    name: "X (Twitter)",
    color: "#111827",
    description: "Real-time posts, threads, mentions monitoring, and OAuth 2.0 PKCE publishing.",
    oauthSupported: true,
    requiredEnvVars: ["X_CLIENT_ID", "X_CLIENT_SECRET"],
    supportsManualToken: true,
  },
  {
    provider: "tiktok",
    name: "TikTok Business",
    color: "#000000",
    description: "Short-form video publishing and creator campaign tracking.",
    oauthSupported: false,
    requiredEnvVars: ["TIKTOK_CLIENT_KEY", "TIKTOK_CLIENT_SECRET"],
    supportsManualToken: true,
  },
  {
    provider: "youtube",
    name: "YouTube Channel",
    color: "#FF0000",
    description: "Shorts, video metadata sync, and comment moderation.",
    oauthSupported: false,
    requiredEnvVars: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
    supportsManualToken: true,
  },
  {
    provider: "whatsapp",
    name: "WhatsApp Business / Channels",
    color: "#25D366",
    description: "Broadcast updates, Storefront catalog links, and DM-to-order concierge.",
    oauthSupported: false,
    requiredEnvVars: ["WHATSAPP_CLOUD_TOKEN", "WHATSAPP_PHONE_NUMBER_ID"],
    supportsManualToken: true,
  },
];
