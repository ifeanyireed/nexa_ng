import type {
  NormalizedPostPayload,
  OAuthTokenBundle,
  SocialAccountProfile,
  SocialPlatformAdapter,
} from "./types";

function getLinkedInCredentials() {
  const clientId = (process.env.LINKEDIN_CLIENT_ID || "").trim();
  const clientSecret = (process.env.LINKEDIN_CLIENT_SECRET || "").trim();
  if (!clientId || !clientSecret) {
    throw new Error("LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET must be configured.");
  }
  return { clientId, clientSecret };
}

const LINKEDIN_SCOPES = ["openid", "profile", "email", "w_member_social"];

export const linkedinAdapter: SocialPlatformAdapter = {
  provider: "linkedin",

  getAuthUrl(state: string, redirectUri: string): string {
    const { clientId } = getLinkedInCredentials();
    const params = new URLSearchParams({
      response_type: "code",
      client_id: clientId,
      redirect_uri: redirectUri,
      state,
      scope: LINKEDIN_SCOPES.join(" "),
    });
    return `https://www.linkedin.com/oauth/v2/authorization?${params.toString()}`;
  },

  async exchangeCode(
    code: string,
    redirectUri: string
  ): Promise<OAuthTokenBundle> {
    const { clientId, clientSecret } = getLinkedInCredentials();
    const body = new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
      client_id: clientId,
      client_secret: clientSecret,
    });

    const res = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      cache: "no-store",
    });
    const data = await res.json();
    if (!res.ok || !data.access_token) {
      throw new Error(
        data?.error_description || data?.error || "LinkedIn OAuth exchange failed."
      );
    }

    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || "",
      expiresInSeconds: Number(data.expires_in || 5184000),
      scopes: LINKEDIN_SCOPES,
      tokenType: data.token_type || "bearer",
    };
  },

  async refreshToken(refreshToken: string): Promise<OAuthTokenBundle> {
    const { clientId, clientSecret } = getLinkedInCredentials();
    const body = new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
    });

    const res = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      cache: "no-store",
    });
    const data = await res.json();
    if (!res.ok || !data.access_token) {
      throw new Error(
        data?.error_description || "LinkedIn token refresh failed."
      );
    }
    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || refreshToken,
      expiresInSeconds: Number(data.expires_in || 5184000),
      scopes: LINKEDIN_SCOPES,
      tokenType: data.token_type || "bearer",
    };
  },

  async fetchProfile(accessToken: string): Promise<SocialAccountProfile> {
    const res = await fetch("https://api.linkedin.com/v2/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });
    const data = await res.json();
    if (!res.ok || !data?.sub) {
      throw new Error("Failed to fetch LinkedIn profile.");
    }
    return {
      externalAccountId: String(data.sub),
      accountHandle: String(data.email || data.sub),
      displayName: String(data.name || "LinkedIn Profile"),
      avatarUrl: data.picture || "",
    };
  },

  async publishPost(
    accessToken: string,
    payload: NormalizedPostPayload,
    accountMeta?: { externalAccountId: string; metadata?: Record<string, any> }
  ): Promise<{ externalPostId: string; permalink?: string }> {
    const authorId = String(accountMeta?.externalAccountId || "").trim();
    if (!authorId) {
      throw new Error("LinkedIn author ID is missing for publishing.");
    }

    const res = await fetch("https://api.linkedin.com/v2/ugcPosts", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        "X-Restli-Protocol-Version": "2.0.0",
      },
      body: JSON.stringify({
        author: `urn:li:person:${authorId}`,
        lifecycleState: "PUBLISHED",
        specificContent: {
          "com.linkedin.ugc.ShareContent": {
            shareCommentary: { text: payload.caption },
            shareMediaCategory: "NONE",
          },
        },
        visibility: {
          "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC",
        },
      }),
      cache: "no-store",
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.message || "LinkedIn post publish failed.");
    }
    const postId = String(res.headers.get("x-restli-id") || data?.id || "");
    return { externalPostId: postId };
  },
};
